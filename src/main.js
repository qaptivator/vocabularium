import { Application, Container, Graphics, Text } from 'pixi.js'

const GRID_WIDTH = 5
const SQUARE_SIZE = 60
const SQUARE_SPACING = 10

const LETTER_STATUSES = {
	CORRECT: '#6aaa64',
	PRESENT: '#c9b458',
	ABSENT: '#787c7e'
}

// Animation utilities
class Tween {
	constructor(target, duration, easing = 'easeOut') {
		this.target = target
		this.duration = duration
		this.easing = easing
		this.elapsed = 0
		this.props = {}
		this.startValues = {}
		this.isActive = true
	}

	to(props) {
		for (const key in props) {
			this.startValues[key] = this.target[key]
			this.props[key] = props[key]
		}
		return this
	}

	easeOutBack(t) {
		const c1 = 1.70158
		const c3 = c1 + 1
		return c3 * t * t * t - c1 * t * t
	}

	easeOutElastic(t) {
		const c4 = (2 * Math.PI) / 3
		return t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1
	}

	easeOutQuad(t) {
		return 1 - (1 - t) * (1 - t)
	}

	easeInOutQuad(t) {
		return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t
	}

	update(deltaTime) {
		this.elapsed += deltaTime
		const progress = Math.min(this.elapsed / this.duration, 1)

		let easedProgress
		if (this.easing === 'easeOut') {
			easedProgress = this.easeOutQuad(progress)
		} else if (this.easing === 'easeOutElastic') {
			easedProgress = this.easeOutElastic(progress)
		} else if (this.easing === 'easeOutBack') {
			easedProgress = this.easeOutBack(progress)
		} else if (this.easing === 'easeInOutQuad') {
			easedProgress = this.easeInOutQuad(progress)
		}

		for (const key in this.props) {
			const start = this.startValues[key]
			const end = this.props[key]
			this.target[key] = start + (end - start) * easedProgress
		}

		if (progress >= 1) {
			this.isActive = false
		}
	}
}

;(async () => {
	const app = new Application()
	await app.init({ background: '#121213', resizeTo: window })
	document.body.appendChild(app.canvas)

	const gameState = {
		currentRow: 0,
		currentLetters: [],
		submittedRows: [],
		isSubmitting: false
	}

	const tweens = []
	const cameraState = { y: 0, bobbleX: 0, bobbleY: 0, bobbleRotation: 0 }
	let timeSinceLastInput = 0

	// Create vignette effect - fade at top
	const vignette = new Graphics()
	app.stage.addChild(vignette)

	function updateVignette() {
		vignette.clear()
		const vignetteHeight = app.screen.height * 0.4
		
		// Draw top vignette fade
		for (let i = 0; i < vignetteHeight; i++) {
			const alpha = (1 - i / vignetteHeight) * 0.8
			vignette.rect(0, i, app.screen.width, 1)
			vignette.fill({ color: '#121213', alpha })
		}
	}

	updateVignette()

	// Main container for the game grid
	const gridContainer = new Container()
	app.stage.addChild(gridContainer)

	// Container for outlines (never tweens)
	const outlinesContainer = new Container()
	gridContainer.addChild(outlinesContainer)

	// Container for tweened boxes
	const boxesContainer = new Container()
	gridContainer.addChild(boxesContainer)

	// Position grid horizontally centered
	const gridWidth = GRID_WIDTH * (SQUARE_SIZE + SQUARE_SPACING) - SQUARE_SPACING
	const baseGridX = Math.max(20, (app.screen.width - gridWidth) / 2)
	gridContainer.x = baseGridX

	// Create rows dynamically as needed
	const squares = []
	const squareAnimStates = []

	function createRow(rowIndex) {
		const rowSquares = []
		const rowAnimStates = []
		const y = rowIndex * (SQUARE_SIZE + SQUARE_SPACING)

		for (let col = 0; col < GRID_WIDTH; col++) {
			const x = col * (SQUARE_SIZE + SQUARE_SPACING)

			// Outline placeholder (never tweens, stays in outlinesContainer)
			const outline = new Graphics()
			outline.x = x + SQUARE_SIZE / 2
			outline.y = y + SQUARE_SIZE / 2
			outline.pivot.set(SQUARE_SIZE / 2, SQUARE_SIZE / 2)
			outline.rect(-SQUARE_SIZE / 2, -SQUARE_SIZE / 2, SQUARE_SIZE, SQUARE_SIZE)
			outline.stroke({ color: '#3a3a3c', width: 2 })
			outline.alpha = 0 // Will be set to 1 when this is the current row
			outlinesContainer.addChild(outline)

			// Tweened square container
			const square = new Container()
			square.pivot.set(SQUARE_SIZE / 2, SQUARE_SIZE / 2)
			square.x = x + SQUARE_SIZE / 2
			square.y = y + SQUARE_SIZE / 2

			// Draw background rectangle (invisible by default)
			const bg = new Graphics()
			bg.rect(-SQUARE_SIZE / 2, -SQUARE_SIZE / 2, SQUARE_SIZE, SQUARE_SIZE)
			bg.fill({ color: '#2a2a2d', alpha: 0 })
			bg.stroke({ color: '#565758', width: 2, alpha: 0 })

			// Glow effect
			const glow = new Graphics()
			glow.rect(-SQUARE_SIZE / 2, -SQUARE_SIZE / 2, SQUARE_SIZE, SQUARE_SIZE)
			glow.stroke({ color: '#ffffff', width: 0, alpha: 0 })

			// Text for the letter
			const letterText = new Text({
				text: '',
				style: {
					fontFamily: 'Arial, sans-serif',
					fontSize: 40,
					fontWeight: 'bold',
					fill: '#ffffff'
				}
			})
			letterText.anchor.set(0.5)
			letterText.x = 0
			letterText.y = 0

			square.addChild(bg)
			square.addChild(glow)
			square.addChild(letterText)
			square.bg = bg
			square.glow = glow
			square.letterText = letterText
			square.outline = outline

			boxesContainer.addChild(square)
			rowSquares.push(square)
			rowAnimStates.push({ scale: 1, glowAlpha: 0, rotation: 0, skewX: 0, bgAlpha: 1 })
		}

		squares.push(rowSquares)
		squareAnimStates.push(rowAnimStates)
	}

	// Create first row
	createRow(0)

	function updateOutlineVisibility() {
		// Hide all outlines
		for (let i = 0; i < outlinesContainer.children.length; i++) {
			outlinesContainer.children[i].alpha = 0
		}
		// Show only current row outlines
		const currentRowStartIndex = gameState.currentRow * GRID_WIDTH
		for (let i = 0; i < GRID_WIDTH; i++) {
			if (currentRowStartIndex + i < outlinesContainer.children.length) {
				outlinesContainer.children[currentRowStartIndex + i].alpha = 1
			}
		}
	}

	// Update camera to center on current row
	function updateCamera() {
		const targetY = gameState.currentRow * (SQUARE_SIZE + SQUARE_SPACING) - (app.screen.height / 2 - SQUARE_SIZE / 2)
		const cameraTween = new Tween(cameraState, 250, 'easeInOutQuad')
		cameraTween.to({ y: targetY })
		tweens.push(cameraTween)
	}

	updateOutlineVisibility()
	updateCamera()



	function addLetter(letter) {
		if (gameState.currentLetters.length >= GRID_WIDTH || gameState.isSubmitting) {
			return
		}

		// Ensure row exists
		if (!squares[gameState.currentRow]) {
			createRow(gameState.currentRow)
		}

		gameState.currentLetters.push(letter)
		const colIndex = gameState.currentLetters.length - 1
		const square = squares[gameState.currentRow][colIndex]
		const animState = squareAnimStates[gameState.currentRow][colIndex]

		// Set the letter text
		square.letterText.text = letter.toUpperCase()

		// Show the background with gray color
		square.bg.clear()
		square.bg.rect(-SQUARE_SIZE / 2, -SQUARE_SIZE / 2, SQUARE_SIZE, SQUARE_SIZE)
		square.bg.fill({ color: '#787c7e', alpha: 1 })
		square.bg.stroke({ color: '#565758', width: 2 })

		// Reset animation state
		animState.scale = 1.3
		animState.rotation = -0.15
		animState.skewX = 0.1
		animState.glowAlpha = 0.4

		// Bounce and settle tween
		const tween = new Tween(animState, 600, 'easeOutElastic')
		tween.to({
			scale: 1,
			rotation: 0,
			skewX: 0,
			glowAlpha: 0
		})
		tweens.push(tween)
	}

	function removeLetter() {
		if (gameState.currentLetters.length === 0 || gameState.isSubmitting) {
			return
		}

		const colIndex = gameState.currentLetters.length - 1
		const square = squares[gameState.currentRow][colIndex]
		const animState = squareAnimStates[gameState.currentRow][colIndex]

		// Rotate out and fade - more exaggerated
		const tween = new Tween(animState, 250, 'easeOut')
		tween.to({ 
			rotation: 0.3,
			scale: 0.6,
			bgAlpha: 0,
			skewX: -0.2
		})
		tweens.push(tween)

		gameState.currentLetters.pop()

		setTimeout(() => {
			square.letterText.text = ''
			// Hide the background completely
			square.bg.clear()
			// Reset animation state for next letter
			animState.scale = 1
			animState.rotation = 0
			animState.skewX = 0
			animState.bgAlpha = 1
		}, 250)
	}

	function submitRow() {
		if (gameState.currentLetters.length !== GRID_WIDTH || gameState.isSubmitting) {
			return
		}

		gameState.isSubmitting = true

		const statuses = Object.keys(LETTER_STATUSES)
		const rowData = gameState.currentLetters.map(letter => ({
			letter,
			status: statuses[Math.floor(Math.random() * statuses.length)]
		}))

		gameState.submittedRows.push(rowData)

		// Staggered reveal animation
		rowData.forEach((letterData, colIndex) => {
			setTimeout(() => {
				const square = squares[gameState.currentRow][colIndex]
				const animState = squareAnimStates[gameState.currentRow][colIndex]
				const statusColor = LETTER_STATUSES[letterData.status]

			// Update color immediately
			square.bg.clear()
			square.bg.rect(-SQUARE_SIZE / 2, -SQUARE_SIZE / 2, SQUARE_SIZE, SQUARE_SIZE)
			square.bg.fill({ color: statusColor })
			square.bg.stroke({ color: statusColor, width: 2 })

			// Shake and scale tween - more exaggerated
			animState.scale = 0.5
			animState.rotation = Math.random() * 0.4 - 0.2
			animState.glowAlpha = 0.8

			const tween = new Tween(animState, 600, 'easeOutElastic')
			tween.to({
				scale: 1,
				rotation: 0,
				glowAlpha: 0
			})
			tweens.push(tween)
			}, colIndex * 150)
		})

		// Move to next row and camera
		setTimeout(() => {
			gameState.currentRow++
			gameState.currentLetters = []
			gameState.isSubmitting = false
			// Ensure the new row exists
			if (!squares[gameState.currentRow]) {
				createRow(gameState.currentRow)
			}
			updateOutlineVisibility()
			updateCamera()
		}, rowData.length * 150 + 300)
	}

	// Keyboard event listeners
	window.addEventListener('keydown', (event) => {
		const key = event.key.toLowerCase()

		if (/^[a-z]$/.test(key)) {
			addLetter(key)
		} else if (event.key === 'Backspace') {
			removeLetter()
		} else if (event.key === 'Enter') {
			submitRow()
		}
	})

	// Animation loop
	app.ticker.add(() => {
		// Update tweens
		const deltaTime = app.ticker.deltaMS
		for (let i = tweens.length - 1; i >= 0; i--) {
			tweens[i].update(deltaTime)
			if (!tweens[i].isActive) {
				tweens.splice(i, 1)
			}
		}

		// Update idle timer and bobble effect
		if (!gameState.isSubmitting) {
			timeSinceLastInput += deltaTime
		}
		
		const bobbleTime = timeSinceLastInput / 1000
		cameraState.bobbleX = Math.sin(bobbleTime * 2) * 8
		cameraState.bobbleY = Math.cos(bobbleTime * 1.5) * 6
		cameraState.bobbleRotation = Math.sin(bobbleTime * 1.2) * 0.01

		// Update camera position with bobble
		gridContainer.y = -cameraState.y + cameraState.bobbleY
		gridContainer.x = baseGridX + cameraState.bobbleX
		gridContainer.rotation = cameraState.bobbleRotation

		// Update square visuals
		for (let row = 0; row < squares.length; row++) {
			for (let col = 0; col < GRID_WIDTH; col++) {
				if (squares[row] && squares[row][col]) {
					const square = squares[row][col]
					const animState = squareAnimStates[row][col]

					square.scale.set(animState.scale)
					square.rotation = animState.rotation
					square.skew.x = animState.skewX
					square.glow.alpha = animState.glowAlpha
					square.glow.scale.set(1 + animState.glowAlpha * 0.5)
					square.bg.alpha = animState.bgAlpha
					square.letterText.alpha = animState.bgAlpha
				}
			}
		}
	})
})()
