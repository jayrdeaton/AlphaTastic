import { useAudioPool } from '@rific/feedback-press/audio'
import { useSelector } from 'react-redux'

import type { RootState } from '@/redux/store'

// Relative, not the @/ alias - see useSoundEffects.ts's own comment on why static asset
// requires in this codebase stick to plain relative paths.
const CLICK_SOUND = require('../../assets/sounds/click.wav')

// The app-wide press sound (PackRoot's useFeedbackSounds is the only caller). useAudioPool with the
// store's Sound setting, not useGatedAudioPool: the shell calls this above the FeedbackPressProvider it
// feeds, where useGatedAudioPool would read the package's default setting instead of the player's. The
// provider checks the setting again before each press's sound.
//
// Its own hook, not part of useSoundEffects.ts, so the root doesn't make players for the four clips only
// the boards play. No poolSize: fast typing on the on-screen keyboard overlaps clicks, which the
// default covers.
export const useClickSound = () => {
  const enabled = useSelector((state: RootState) => state.sound.enabled)
  const playClick = useAudioPool(CLICK_SOUND, { enabled })
  return { playClick }
}
