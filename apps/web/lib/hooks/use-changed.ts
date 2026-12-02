import { useState } from 'react'

/**
 * True on the render where `value` differs from the previous render.
 *
 * Use it to adjust state when a prop changes, by calling setState during render
 * (https://react.dev/learn/you-might-not-need-an-effect). Unlike syncing in an
 * effect, users never see a frame with stale state.
 *
 * Pass `initial` to choose what the first render is compared with; by default
 * the first render does not count as a change.
 */
export function useChanged<T>(value: T, initial: T = value): boolean {
  // Boxed, because useState would call a function value instead of storing it
  const [previous, setPrevious] = useState({ value: initial })
  if (Object.is(previous.value, value)) return false
  setPrevious({ value })
  return true
}
