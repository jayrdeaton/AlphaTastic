import { HowToPlayDialog, type HowToPlayDialogProps } from '@tastic/hud/guide'
import { JSX } from 'react'

import { ReadableAccent } from './ReadableAccent'

// The pack's How to Play dialog (PackDefinition.HowToPlay): hud's, with the player's own color kept
// readable on the card, as the gameplay dialogs are. The shell opens it over a game's board the first time
// it's started (GameGuide.atStart) and from a setup page's Settings, with that game's cards
// (constants/guideSteps.tsx).
export const HowToPlay = (props: HowToPlayDialogProps): JSX.Element => (
  <ReadableAccent>
    <HowToPlayDialog {...props} />
  </ReadableAccent>
)
