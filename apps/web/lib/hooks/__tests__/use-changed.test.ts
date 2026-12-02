/**
 * @vitest-environment jsdom
 */
import { describe, expect, it } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useState } from 'react'
import { useChanged } from '../use-changed'

/** Counts changes, the way components use the hook. */
function useChangeCount<T>(value: T, initial: T = value) {
  const [count, setCount] = useState(0)
  if (useChanged(value, initial)) setCount(count + 1)
  return count
}

describe('useChanged', () => {
  it('reports each change once and ignores the first render', () => {
    const { result, rerender } = renderHook(({ v }) => useChangeCount(v), {
      initialProps: { v: 'a' },
    })
    expect(result.current).toBe(0)
    rerender({ v: 'a' })
    expect(result.current).toBe(0)
    rerender({ v: 'b' })
    rerender({ v: 'b' })
    expect(result.current).toBe(1)
  })

  it('compares the first render with an explicit initial value', () => {
    const { result } = renderHook(() => useChangeCount(true, false))
    expect(result.current).toBe(1)
  })

  it('stores functions instead of calling them', () => {
    let calls = 0
    const a = () => calls++
    const b = () => calls++
    const { result, rerender } = renderHook(({ v }) => useChangeCount(v), {
      initialProps: { v: a },
    })
    rerender({ v: b })
    expect(result.current).toBe(1)
    expect(calls).toBe(0)
  })
})
