import { JSX, memo, type ReactNode, useEffect, useId, useLayoutEffect, useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import { useTheme } from 'react-native-paper'
import Animated, { Easing, type SharedValue, useAnimatedProps, useSharedValue, withDelay, withTiming } from 'react-native-reanimated'
import Svg, { Circle, ClipPath, Defs, G, Line, Path, Rect } from 'react-native-svg'

import { WORD_SWEEP_DELAY_MS } from '@/modes/shared/sceneReveal'
import { glyphWidth, sketchGlyphPath } from '@/modes/shared/sketchLetter'
import { DRAW_EASING, DRAW_MS } from '@/modes/shared/sketchShapes'
import { type FoundWord, type GridCell, snapWordSearchSelection, wordSearchCellAt, type WordSearchGrid as Board } from '@/utils/wordSearch'

type Selection = { start: GridCell; end: GridCell }

export type WordSearchGridProps = {
  board: Pick<Board, 'size' | 'grid'>
  cellSize: number
  found: readonly FoundWord[]
  // The letters Hint has circled, one inside each of the words not found yet.
  rings?: readonly GridCell[]
  disabled: boolean
  onSelect: (start: GridCell, end: GridCell) => void
  // Wipes the grid in row by row as the board opens (GridWipe), once, as it mounts.
  entrance?: boolean
}

const LETTER_HEIGHT = 0.58
const BAND_WIDTH = 0.76
const FOUND_OPACITY = 0.38
const SELECTION_OPACITY = 0.55
const RING_RADIUS = 0.42
const RING_FILL_OPACITY = 0.28

const sameCell = (a: GridCell, b: GridCell) => a.row === b.row && a.col === b.col

// The whole grid as one path in the board's sketch letters: 144 letters of separate strokes would be
// hundreds of native views, and it never changes during a puzzle.
const lettersPath = (grid: string[][], cellSize: number): string => {
  const height = cellSize * LETTER_HEIGHT
  const top = (cellSize - height) / 2
  return grid.flatMap((letters, row) => letters.map((letter, col) => sketchGlyphPath(letter, col * cellSize + (cellSize - glyphWidth(letter, height)) / 2, row * cellSize + top, height))).join(' ')
}

// The grid's opening wipe (Jay, 2026-12-16), its part of the board's sweep (sceneReveal.ts): each row
// wiped in from the left, the bottom row first, carrying on the sweep up the board. `reveal` counts the
// milliseconds since the grid's turn came; each row's strip widens across it over DRAW_MS from its own
// start. Rows abut on whole points (cellSize is whole), so the finished clip leaves no seam.
const GRID_ROW_STAGGER_MS = 30
const gridWipeMs = (rows: number): number => (rows - 1) * GRID_ROW_STAGGER_MS + DRAW_MS

const AnimatedRect = Animated.createAnimatedComponent(Rect)

const WipeRow = ({ reveal, row, rows, cellSize, width }: { reveal: SharedValue<number>; row: number; rows: number; cellSize: number; width: number }): JSX.Element => {
  const startMs = (rows - 1 - row) * GRID_ROW_STAGGER_MS
  const animatedProps = useAnimatedProps(() => ({ width: width * DRAW_EASING(Math.min(1, Math.max(0, (reveal.value - startMs) / DRAW_MS))) }), [width, startMs])
  return <AnimatedRect x={0} y={row * cellSize} height={cellSize} animatedProps={animatedProps} />
}

// Clips what's drawn inside it to the rows wiped in so far; with no `reveal`, draws it as it is.
const GridWipe = ({ reveal, rows, cellSize, width, children }: { reveal?: SharedValue<number>; rows: number; cellSize: number; width: number; children: ReactNode }): JSX.Element => {
  const id = `grid${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  if (!reveal) return <>{children}</>
  return (
    <>
      <Defs>
        <ClipPath id={id}>
          {Array.from({ length: rows }, (_, row) => (
            <WipeRow key={row} reveal={reveal} row={row} rows={rows} cellSize={cellSize} width={width} />
          ))}
        </ClipPath>
      </Defs>
      <G clipPath={`url(#${id})`}>{children}</G>
    </>
  )
}

const GridLetters = memo(({ grid, cellSize, reveal }: { grid: string[][]; cellSize: number; reveal?: SharedValue<number> }): JSX.Element => {
  const theme = useTheme()
  const d = useMemo(() => lettersPath(grid, cellSize), [grid, cellSize])
  const width = cellSize * grid[0].length
  return (
    <Svg width={width} height={cellSize * grid.length} style={StyleSheet.absoluteFill} pointerEvents='none'>
      <GridWipe reveal={reveal} rows={grid.length} cellSize={cellSize} width={width}>
        <Path testID='word-search-letters' d={d} fill='none' stroke={theme.colors.onSurface} strokeWidth={Math.max(1.5, cellSize * 0.07)} strokeLinecap='round' strokeLinejoin='round' />
      </GridWipe>
    </Svg>
  )
})
GridLetters.displayName = 'GridLetters'

// The band laid over a word, under the letters so they stay readable.
const Band = ({ start, end, cellSize, color, opacity, testID }: Selection & { cellSize: number; color: string; opacity: number; testID?: string }): JSX.Element => <Line testID={testID} x1={(start.col + 0.5) * cellSize} y1={(start.row + 0.5) * cellSize} x2={(end.col + 0.5) * cellSize} y2={(end.row + 0.5) * cellSize} stroke={color} strokeOpacity={opacity} strokeWidth={cellSize * BAND_WIDTH} strokeLinecap='round' />

type SelectionPanOptions = Pick<WordSearchGridProps, 'cellSize' | 'disabled'> & { size: number; onChange: (selection: Selection | null) => void }
type SelectionHandler = WordSearchGridProps['onSelect']

// The drag that picks a straight line of letters. It reports a change only when the finger reaches
// another cell, and a selection only when it was really dragged and let go. Its state lives in an object
// because the worklets Babel plugin copies the variables a gesture callback closes over, even with
// runOnJS: a plain `let` would stay null in every callback but the one that set it. The handler is set
// separately (see WordSearchGrid) so a new one doesn't need a new gesture.
const createSelectionPan = ({ cellSize, size, disabled, onChange }: SelectionPanOptions) => {
  const drag: { selection: Selection | null; onSelect: SelectionHandler | null } = { selection: null, onSelect: null }
  const show = (next: Selection | null) => {
    drag.selection = next
    onChange(next)
  }
  const setOnSelect = (handler: SelectionHandler) => {
    drag.onSelect = handler
  }
  const gesture = Gesture.Pan()
    .runOnJS(true)
    .enabled(!disabled)
    .maxPointers(1)
    .minDistance(0)
    .shouldCancelWhenOutside(false)
    .onBegin(({ x, y }) => {
      const start = wordSearchCellAt(x, y, cellSize, size)
      show({ start, end: start })
    })
    .onUpdate(({ x, y }) => {
      const current = drag.selection
      if (!current) return
      const end = snapWordSearchSelection(current.start, x, y, cellSize, size)
      if (!sameCell(end, current.end)) show({ start: current.start, end })
    })
    .onFinalize((_event, success) => {
      const finished = drag.selection
      show(null)
      if (success && finished && !sameCell(finished.start, finished.end)) drag.onSelect?.(finished.start, finished.end)
    })
  return { gesture, setOnSelect }
}

const NO_RINGS: readonly GridCell[] = []

// The grid. Only the band under the finger changes during a drag.
export const WordSearchGrid = memo(({ board, cellSize, found, rings = NO_RINGS, disabled, onSelect, entrance = false }: WordSearchGridProps): JSX.Element => {
  const theme = useTheme()
  const { size, grid } = board
  const side = cellSize * size
  const foundColors = [theme.colors.primary, theme.colors.secondary, theme.colors.tertiary]
  const [selection, setSelection] = useState<Selection | null>(null)
  const { gesture, setOnSelect } = useMemo(() => createSelectionPan({ cellSize, size, disabled, onChange: setSelection }), [cellSize, size, disabled])
  // The parent's handler changes with every word found, and a new gesture has to be attached again: a
  // quick next drag could start in that gap and be lost. So the gesture stays, and is told the latest.
  useLayoutEffect(() => setOnSelect(onSelect), [setOnSelect, onSelect])
  const reveal = useSharedValue(0)
  useEffect(() => {
    if (!entrance) return
    const totalMs = gridWipeMs(size)
    reveal.value = withDelay(WORD_SWEEP_DELAY_MS, withTiming(totalMs, { duration: totalMs, easing: Easing.linear }))
    // Once, as the grid mounts with its puzzle.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const wipe = entrance ? reveal : undefined

  return (
    <GestureDetector gesture={gesture}>
      <View testID='word-search-grid' accessibilityLabel='Letter grid. Drag across letters to select a word.' style={{ width: side, height: side }}>
        <Svg width={side} height={side} style={StyleSheet.absoluteFill} pointerEvents='none'>
          <GridWipe reveal={wipe} rows={size} cellSize={cellSize} width={side}>
            {found.map((word, i) => (
              <Band key={word.id} testID={`word-search-found-${word.id}`} start={word.start} end={word.end} cellSize={cellSize} color={foundColors[i % foundColors.length]} opacity={FOUND_OPACITY} />
            ))}
            {/* In the tertiary, Hint's color, as its pip is on Hangman's board. */}
            {rings.map(({ row, col }) => (
              <Circle key={`${row}:${col}`} testID={`word-search-ring-${row}-${col}`} cx={(col + 0.5) * cellSize} cy={(row + 0.5) * cellSize} r={cellSize * RING_RADIUS} fill={theme.colors.tertiary} fillOpacity={RING_FILL_OPACITY} stroke={theme.colors.tertiary} strokeWidth={Math.max(2, cellSize * 0.09)} />
            ))}
            {selection ? <Band testID='word-search-selection' start={selection.start} end={selection.end} cellSize={cellSize} color={theme.colors.primary} opacity={SELECTION_OPACITY} /> : null}
          </GridWipe>
        </Svg>
        <GridLetters grid={grid} cellSize={cellSize} reveal={wipe} />
      </View>
    </GestureDetector>
  )
})
WordSearchGrid.displayName = 'WordSearchGrid'

const SAMPLE_GRID = ['SEARCHKTL', 'MWPDFQOUB', 'TOGHIVRNE', 'KRAJNZDXM', 'LDUYDSWCA', 'PQEBETGHR', 'FNZORMIKY', 'CVHASLUPT', 'GRIDQJNEW'].map((row) => [...row])
const SAMPLE_WORDS: FoundWord[] = [
  { id: 'search', start: { row: 0, col: 0 }, end: { row: 0, col: 5 } },
  { id: 'word', start: { row: 1, col: 1 }, end: { row: 4, col: 1 } },
  { id: 'finder', start: { row: 1, col: 4 }, end: { row: 6, col: 4 } },
  { id: 'grid', start: { row: 8, col: 0 }, end: { row: 8, col: 3 } }
]

// A sample grid with words already found, for Home's card and the setup page: its first `rows` rows.
export const WordSearchArt = memo(({ rows = SAMPLE_GRID.length, cellSize }: { rows?: number; cellSize: number }): JSX.Element => {
  const theme = useTheme()
  const grid = useMemo(() => SAMPLE_GRID.slice(0, rows), [rows])
  const colors = [theme.colors.primary, theme.colors.secondary, theme.colors.tertiary]
  const width = cellSize * SAMPLE_GRID[0].length
  const height = cellSize * rows
  return (
    <View testID='word-search-art' accessibilityElementsHidden importantForAccessibility='no-hide-descendants' style={{ width, height }}>
      <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents='none'>
        {SAMPLE_WORDS.filter((word) => word.end.row < rows).map((word, i) => (
          <Band key={word.id} start={word.start} end={word.end} cellSize={cellSize} color={colors[i % colors.length]} opacity={FOUND_OPACITY} />
        ))}
      </Svg>
      <GridLetters grid={grid} cellSize={cellSize} />
    </View>
  )
})
WordSearchArt.displayName = 'WordSearchArt'
