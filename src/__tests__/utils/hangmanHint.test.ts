import { pickHintLetter } from '@/utils/hangmanHint'

describe('pickHintLetter', () => {
  it('picks among the letters of the word not guessed yet, each once', () => {
    // HELLO WORLD's open letters, in the order they first appear, less the guessed L and Z.
    const open = ['H', 'E', 'O', 'W', 'R', 'D']
    open.forEach((letter, index) => {
      expect(pickHintLetter('HELLO WORLD', ['L', 'Z'], () => index / open.length)).toBe(letter)
    })
  })

  it('never picks a space', () => {
    expect(pickHintLetter('A B', ['A'], () => 0)).toBe('B')
  })

  it('is null once every letter is in', () => {
    expect(pickHintLetter('CAT', ['T', 'A', 'C'])).toBeNull()
  })
})
