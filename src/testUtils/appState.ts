import { act } from '@testing-library/react-native'
import { AppState, type AppStateStatus } from 'react-native'

// The app going to the background and back, for a test: the Jest mock's AppState never changes and its
// listeners are never removed, so this stands in for both.
export const fakeAppState = (): ((state: AppStateStatus) => Promise<void>) => {
  const handlers = new Set<(state: AppStateStatus) => void>()
  const set = (state: AppStateStatus) => {
    ;(AppState as unknown as { currentState: AppStateStatus }).currentState = state
  }
  set('active')
  jest.mocked(AppState.addEventListener).mockImplementation((event, handler) => {
    if (event === 'change') handlers.add(handler as (state: AppStateStatus) => void)
    return { remove: () => void handlers.delete(handler as (state: AppStateStatus) => void) } as ReturnType<typeof AppState.addEventListener>
  })
  return async (state) => {
    await act(async () => {
      set(state)
      for (const handler of [...handlers]) handler(state)
    })
  }
}
