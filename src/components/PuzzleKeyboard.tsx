import { useAutoPaperTheme } from '@rific/auto-paper'
import { Pressable } from '@rific/feedback-press'
import { JSX, memo, useEffect, useState } from 'react'
import { type LayoutChangeEvent, StyleSheet, View } from 'react-native'
import { Icon, Text } from 'react-native-paper'
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated'

import { keyType } from '@/constants/typography'
import { useKeyboardLayout } from '@/hooks/useKeyboardLayout'
import { KEYBOARD_SWEEP_DELAY_MS } from '@/modes/shared/sceneReveal'

import { ENTRANCE_COLUMN_STAGGER_MS, ENTRANCE_DURATION_MS, KEY_MARGIN, KeyFill, LAYOUT_ROWS } from './Keyboard'

const KEY_HEIGHT = 42
const ROW_MARGIN = 4
const ERASE_KEYS_WIDE = 1.5
const KEY_HIT_SLOP = { top: ROW_MARGIN, bottom: ROW_MARGIN, left: KEY_MARGIN, right: KEY_MARGIN }

// A key's fill, drawn in when it mounts: at its turn in the board's opening sweep (entranceAt, a time),
// or at once for a fill that changes later (a letter written or freed), which remounts it.
const SweptKeyFill = ({ width, color, entranceAt }: { width: number; color: string; entranceAt: number }): JSX.Element => {
  const [delayMs] = useState(() => Math.max(0, entranceAt - Date.now()))
  return <KeyFill width={width} height={KEY_HEIGHT} color={color} start delayMs={delayMs} />
}

type PuzzleKeyProps = { label: string; width?: number; used: boolean; disabled: boolean; onPress: () => void; icon?: string; entranceDelayMs?: number }

const PuzzleKey = ({ label, width, used, disabled, onPress, icon, entranceDelayMs }: PuzzleKeyProps): JSX.Element => {
  const { colors } = useAutoPaperTheme()
  const fill = used ? colors.surfaceVariant : colors.primary
  const ink = used ? colors.onSurfaceVariant : colors.onPrimary
  // As Hangman's keys come in (Keyboard.tsx): the fill wiped in and the key faded up with it, column by
  // column. The time it's due, so a fill that changes before then still waits for it.
  const [entranceAt] = useState(() => (entranceDelayMs === undefined ? 0 : Date.now() + entranceDelayMs))
  const opacity = useSharedValue(entranceDelayMs === undefined ? 1 : 0)
  useEffect(() => {
    if (entranceDelayMs !== undefined) opacity.value = withDelay(entranceDelayMs, withTiming(1, { duration: ENTRANCE_DURATION_MS, easing: Easing.out(Easing.cubic) }))
    // Once, as the key mounts with its board.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const entranceStyle = useAnimatedStyle(() => ({ opacity: opacity.value }))
  // The fade on its own view, so a dimmed key (a given letter) still waits for its turn.
  return (
    <Animated.View style={entranceStyle}>
      <View style={disabled && styles.keyOff}>
        {width !== undefined ? <SweptKeyFill key={fill} width={width} color={fill} entranceAt={entranceAt} /> : null}
        <Pressable onPress={onPress} disabled={disabled} hitSlop={KEY_HIT_SLOP} accessibilityRole='button' accessibilityLabel={label} accessibilityState={{ disabled, selected: used }} style={[styles.key, width !== undefined && { width }]}>
          {icon ? (
            <Icon source={icon} size={20} color={ink} />
          ) : (
            <Text variant='titleSmall' style={[keyType, { color: ink }]}>
              {label}
            </Text>
          )}
        </Pressable>
      </View>
    </Animated.View>
  )
}

export type PuzzleKeyboardProps = {
  // Letters already written somewhere: still pressable, since writing one moves it.
  used: ReadonlySet<string>
  // Letters that can't be written: the puzzle gave them or a hint fixed them.
  fixed: ReadonlySet<string>
  disabled: boolean
  onLetter: (letter: string) => void
  onErase: () => void
  // Sweeps the keys in as the board opens (sceneReveal.ts), column by column as Hangman's do.
  entrance?: boolean
}

// The letter keys for a puzzle where an answer can change, in the player's keyboard layout and the
// Hangman keyboard's hand-drawn look. Hangman's own spends a key for good once it's pressed.
export const PuzzleKeyboard = memo(({ used, fixed, disabled, onLetter, onErase, entrance = false }: PuzzleKeyboardProps): JSX.Element => {
  const { layout } = useKeyboardLayout()
  const rows = LAYOUT_ROWS[layout]
  const [containerWidth, setContainerWidth] = useState(0)
  const handleLayout = ({ nativeEvent }: LayoutChangeEvent) => setContainerWidth(nativeEvent.layout.width)
  const columns = Math.max(...rows.map((row) => row.length))
  const keyWidth = containerWidth > 0 ? containerWidth / columns - KEY_MARGIN * 2 : undefined
  const entranceDelay = (column: number) => (entrance ? KEYBOARD_SWEEP_DELAY_MS + column * ENTRANCE_COLUMN_STAGGER_MS : undefined)
  return (
    <View testID='puzzle-keyboard' style={styles.keyboard} onLayout={handleLayout}>
      {rows.map((row, rowIndex) => (
        <View key={row[0]} style={styles.row}>
          {row.map((letter, column) => (
            <PuzzleKey key={letter} label={letter} width={keyWidth} used={used.has(letter) || fixed.has(letter)} disabled={disabled || fixed.has(letter)} onPress={() => onLetter(letter)} entranceDelayMs={entranceDelay(column)} />
          ))}
          {rowIndex === rows.length - 1 ? <PuzzleKey label='Erase' icon='backspace-outline' width={keyWidth === undefined ? undefined : keyWidth * ERASE_KEYS_WIDE} used disabled={disabled} onPress={onErase} entranceDelayMs={entranceDelay(row.length)} /> : null}
        </View>
      ))}
    </View>
  )
})
PuzzleKeyboard.displayName = 'PuzzleKeyboard'

const styles = StyleSheet.create({
  key: { alignItems: 'center', height: KEY_HEIGHT, justifyContent: 'center', marginHorizontal: KEY_MARGIN, minWidth: 24 },
  keyOff: { opacity: 0.45 },
  keyboard: { width: '100%' },
  row: { flexDirection: 'row', justifyContent: 'center', marginVertical: ROW_MARGIN }
})
