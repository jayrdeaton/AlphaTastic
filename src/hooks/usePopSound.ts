import { useGatedAudioPool } from '@rific/feedback-press/audio'

// Relative, not the @/ alias - see useSoundEffects.ts's own comment on why static asset
// requires in this codebase stick to plain relative paths.
const POP_SOUND = require('../../assets/sounds/pop.wav')

// Pooled because FireworksCelebration spawns a burst every 180-420ms while each burst's own animation
// runs ~1200ms - pops can overlap themselves, unlike the single-shot correct/wrong/win/loss sounds.
// useGatedAudioPool checks the player's Sound setting.
export const usePopSound = () => {
  const playPop = useGatedAudioPool(POP_SOUND, { poolSize: 4 })
  return { playPop }
}
