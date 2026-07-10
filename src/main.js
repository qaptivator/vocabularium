import { Application, Container, Graphics, Text } from 'pixi.js'

const GRID_WIDTH = 5
const SQUARE_SIZE = 60
const SQUARE_SPACING = 10
const ROWS = 6

const LETTER_STATUSES = {
	CORRECT: '#6aaa64',
	PRESENT: '#c9b458',
	ABSENT: '#787c7e'
}

;(async () => {
	const app = new Application()
	await app.init({ background: '#121213', resizeTo: window })
	document.body.appendChild(app.canvas)

	const gameState = {
		currentRow: 0,
		currentLetters: [],
		submittedRows: [] // Array of arrays containing letter data {letter, status}
	}

	// Main container for the game grid
	const gridContainer = new Container()
	app.stage.addChild(gridContainer)

	// Position grid in center
	gridContainer.x = app.screen.width / 2 - (GRID_WIDTH * (SQUARE_SIZE + SQUARE_SPACING) - SQUARE_SPACING) / 2
	gridContainer.y = 50

	// Create all grid squares (6 rows x 5 columns)
	const squares = []
	for (let row = 0; row < ROWS; row++) {
		const rowSquares = []
		for (let col = 0; col < GRID_WIDTH; col++) {
			const x = col * (SQUARE_SIZE + SQUARE_SPACING)
			const y = row * (SQUARE_SIZE + SQUARE_SPACING)

			const square = new Container()
			square.x = x
			square.y = y

			// Draw outline rectangle
			const outline = new Graphics()
			outline.rect(0, 0, SQUARE_SIZE, SQUARE_SIZE)
			outline.fill({ color: '#121213' })
			outline.stroke({ color: '#3a3a3c', width: 2 })

			// Text for the letter
			const letterText = new Text({
				text: '',
				style: {
					fontFamily: 'Arial, sans-serif',
					fontSize: 32,
					fontWeight: 'bold',
					fill: '#ffffff'
				}
			})
			letterText.anchor.set(0.5)
			letterText.x = SQUARE_SIZE / 2
			letterText.y = SQUARE_SIZE / 2

			square.addChild(outline)
			square.addChild(letterText)
			square.outline = outline
			square.letterText = letterText

			gridContainer.addChild(square)
			rowSquares.push(square)
		}
		squares.push(rowSquares)
	}

	function updateDisplay() {
		// Update current row display
		for (let i = 0; i < GRID_WIDTH; i++) {
			const square = squares[gameState.currentRow][i]
			if (i < gameState.currentLetters.length) {
				square.letterText.text = gameState.currentLetters[i].toUpperCase()
			} else {
				square.letterText.text = ''
			}
		}

		// Update submitted rows
		gameState.submittedRows.forEach((row, rowIndex) => {
			row.forEach((letterData, colIndex) => {
				const square = squares[rowIndex][colIndex]
				square.letterText.text = letterData.letter.toUpperCase()

				// Update background color based on status
				const statusColor = LETTER_STATUSES[letterData.status] || '#3a3a3c'
				square.outline.clear()
				square.outline.rect(0, 0, SQUARE_SIZE, SQUARE_SIZE)
				square.outline.fill({ color: statusColor })
				square.outline.stroke({ color: statusColor, width: 2 })
			})
		})
	}

	function submitRow() {
		if (gameState.currentLetters.length !== GRID_WIDTH) {
			return // Not a complete word
		}

		if (gameState.currentRow >= ROWS) {
			return // Game over
		}

		// Assign random statuses to each letter
		const statuses = Object.keys(LETTER_STATUSES)
		const rowData = gameState.currentLetters.map(letter => ({
			letter,
			status: statuses[Math.floor(Math.random() * statuses.length)]
		}))

		gameState.submittedRows.push(rowData)
		gameState.currentRow++
		gameState.currentLetters = []

		updateDisplay()
	}

	function addLetter(letter) {
		if (gameState.currentLetters.length < GRID_WIDTH) {
			gameState.currentLetters.push(letter)
			updateDisplay()
		}
	}

	function removeLetter() {
		if (gameState.currentLetters.length > 0) {
			gameState.currentLetters.pop()
			updateDisplay()
		}
	}

	// Keyboard event listeners
	window.addEventListener('keydown', (event) => {
		const key = event.key.toLowerCase()

		// Letter key (A-Z)
		if (/^[a-z]$/.test(key)) {
			addLetter(key)
		}
		// Backspace
		else if (event.key === 'Backspace') {
			removeLetter()
		}
		// Enter to submit
		else if (event.key === 'Enter') {
			submitRow()
		}
	})

	// Initial display
	updateDisplay()
})()
