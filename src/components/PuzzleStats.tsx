import { StatRow, StatSection } from '@tastic/hud/chrome'
import type { GameDefinition } from '@tastic/shell'
import { JSX } from 'react'
import { useSelector } from 'react-redux'

import { type PuzzleGameId, WORD_SEARCH_GAME_ID } from '@/constants/games'
import { EMPTY_PUZZLE_GAME_STATS } from '@/redux/puzzleStatsSlice'
import type { RootState } from '@/redux/store'
import { commaString } from '@/utils/commaString'

import { formatElapsed } from './PuzzleScreenParts'

type StatsViewProps = { profileId: string | null }

// A time, a rate or a best with nothing played shows a dash, as Hangman's rates do.
const time = (ms: number | null): string => (ms === null ? '-' : formatElapsed(ms))
const rate = (solved: number, played: number): string => (played > 0 ? `${Math.round((solved / played) * 100)}%` : '-')

// A puzzle game's sections on the shell's Stats tab (GameDefinition.StatsSections): Everyone's (the
// device's record, null) or one profile's, from puzzleStatsSlice.ts. Solo and Pass & Play stay
// separate, as Hangman's do. A puzzle played is one solved or abandoned (one still waiting isn't yet),
// and the times are the solved ones'. Word Search has no hints to count.
export const puzzleStatsSections = (game: PuzzleGameId): GameDefinition['StatsSections'] => {
  const PuzzleStatsSections = ({ profileId }: StatsViewProps): JSX.Element => {
    const stats = useSelector((state: RootState) => (profileId ? state.puzzleStats.profiles[profileId]?.[game] : state.puzzleStats.device[game])) ?? EMPTY_PUZZLE_GAME_STATS
    return (
      <>
        <StatSection label='SOLO'>
          <StatRow label='Puzzles Played' value={commaString(stats.solved + stats.abandoned)} />
          <StatRow label='Puzzles Solved' value={commaString(stats.solved)} />
          <StatRow label='Puzzles Abandoned' value={commaString(stats.abandoned)} />
          <StatRow label='Solve Rate' value={rate(stats.solved, stats.solved + stats.abandoned)} />
          <StatRow label='Best Time' value={time(stats.bestTimeMs)} />
          <StatRow label='Average Time' value={time(stats.solved > 0 ? stats.solveTimeMs / stats.solved : null)} />
          {game === WORD_SEARCH_GAME_ID ? null : <StatRow label='Hints Used' value={commaString(stats.hints)} />}
        </StatSection>
        <StatSection label='PASS & PLAY'>
          <StatRow label='Turns Played' value={commaString(stats.turns)} />
          <StatRow label='Points' value={commaString(stats.points)} />
          <StatRow label='Best Turn' value={stats.turns > 0 ? commaString(stats.bestTurn) : '-'} />
        </StatSection>
      </>
    )
  }
  PuzzleStatsSections.displayName = `${game}StatsSections`
  return PuzzleStatsSections
}
