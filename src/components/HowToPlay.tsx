import { useIsTouchPrimaryDevice } from '@tastic/core'
import { HowToPlayDialog } from '@tastic/hud/guide'
import { JSX, useCallback, useMemo } from 'react'
import { useDispatch } from 'react-redux'

import type { GameId } from '@/constants/games'
import { getGuideSteps } from '@/constants/guideSteps'
import { GUIDE_VERSION, guideSlices } from '@/redux/guideSlice'

import { ReadableAccent } from './ReadableAccent'

// A game's How to Play cards (constants/guideSteps.tsx): over its board the first time it's started
// (GameStartGuide), and from its setup page's Settings. Finishing or skipping them either way counts as
// having seen them.
export const HowToPlay = ({ game, visible, onDismiss }: { game: GameId; visible: boolean; onDismiss?: () => void }): JSX.Element => {
  const dispatch = useDispatch()
  const touch = useIsTouchPrimaryDevice()
  const steps = useMemo(() => getGuideSteps(game, { touch }), [game, touch])
  const handleClose = useCallback(() => {
    dispatch(guideSlices[game].actions.markSeen(GUIDE_VERSION))
    onDismiss?.()
  }, [dispatch, game, onDismiss])
  return (
    <ReadableAccent>
      <HowToPlayDialog visible={visible} steps={steps} onFinish={handleClose} onSkip={handleClose} />
    </ReadableAccent>
  )
}
