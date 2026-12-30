import { useGatedAudioPool } from '@rific/feedback-press/audio'

// Relative, not the @/ alias - these are static require() calls Metro's asset plugin has to
// resolve at bundle time, and every other local-asset require in this codebase (app icons,
// splash images, referenced from app.json/eas.json rather than source) sticks to plain relative
// paths for exactly that reason, so this follows the same safe convention rather than assuming
// alias-based requires are equally reliable there.
const CORRECT_SOUND = require('../../assets/sounds/correct.wav')
const WRONG_SOUND = require('../../assets/sounds/wrong.wav')
const WIN_SOUND = require('../../assets/sounds/win.wav')
const LOSS_SOUND = require('../../assets/sounds/loss.wav')

// One useGatedAudioPool(...) per clip, not a single pool whose source gets replaced per call - these
// can fire back-to-back (a fast player mashing letters) and each needs its own pool to restart or
// overlap independently rather than racing a single shared player. No poolSize override: the
// default already covers fast typing, and a pool of 1 would restart a clip still playing. The hook
// checks the player's Sound setting, and makes no players while it's off.
export const useSoundEffects = () => {
  const playCorrect = useGatedAudioPool(CORRECT_SOUND)
  const playWrong = useGatedAudioPool(WRONG_SOUND)
  const playWin = useGatedAudioPool(WIN_SOUND)
  const playLoss = useGatedAudioPool(LOSS_SOUND)

  return { playCorrect, playWrong, playWin, playLoss }
}
