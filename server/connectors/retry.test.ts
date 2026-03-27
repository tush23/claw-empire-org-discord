import { describe, it, expect, vi } from 'vitest'
import { withRetry } from './retry.js'

describe('withRetry', () => {
  it('returns result on first success', async () => {
    const fn = vi.fn().mockResolvedValue('ok')
    const result = await withRetry(fn, { maxAttempts: 3, backoffMs: 10, backoffMultiplier: 2 })
    expect(result).toBe('ok')
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('retries on 5xx errors and eventually succeeds', async () => {
    const fn = vi.fn()
      .mockRejectedValueOnce(Object.assign(new Error('server error'), { statusCode: 500 }))
      .mockRejectedValueOnce(Object.assign(new Error('server error'), { statusCode: 503 }))
      .mockResolvedValue('ok')
    const result = await withRetry(fn, { maxAttempts: 3, backoffMs: 1, backoffMultiplier: 2 })
    expect(result).toBe('ok')
    expect(fn).toHaveBeenCalledTimes(3)
  })

  it('throws immediately on 400 (non-retryable)', async () => {
    const err = Object.assign(new Error('bad request'), { statusCode: 400 })
    const fn = vi.fn().mockRejectedValue(err)
    await expect(withRetry(fn, { maxAttempts: 3, backoffMs: 1, backoffMultiplier: 2 }))
      .rejects.toMatchObject({ statusCode: 400 })
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('throws immediately on 403 (non-retryable)', async () => {
    const err = Object.assign(new Error('forbidden'), { statusCode: 403 })
    const fn = vi.fn().mockRejectedValue(err)
    await expect(withRetry(fn, { maxAttempts: 3, backoffMs: 1, backoffMultiplier: 2 }))
      .rejects.toMatchObject({ statusCode: 403 })
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('throws after maxAttempts exhausted', async () => {
    const fn = vi.fn().mockRejectedValue(Object.assign(new Error('fail'), { statusCode: 500 }))
    await expect(withRetry(fn, { maxAttempts: 3, backoffMs: 1, backoffMultiplier: 2 }))
      .rejects.toMatchObject({ statusCode: 500 })
    expect(fn).toHaveBeenCalledTimes(3)
  })

  it('respects Retry-After when present', async () => {
    vi.useFakeTimers()
    const err = Object.assign(new Error('rate limited'), { statusCode: 429, retryAfter: 0.05 })
    const fn = vi.fn()
      .mockRejectedValueOnce(err)
      .mockResolvedValue('ok')
    const promise = withRetry(fn, { maxAttempts: 3, backoffMs: 1, backoffMultiplier: 2 })
    await vi.advanceTimersByTimeAsync(60)
    const result = await promise
    expect(result).toBe('ok')
    vi.useRealTimers()
  })

  it('calls onRetry callback with attempt number', async () => {
    const onRetry = vi.fn()
    const fn = vi.fn()
      .mockRejectedValueOnce(Object.assign(new Error('fail'), { statusCode: 500 }))
      .mockResolvedValue('ok')
    await withRetry(fn, { maxAttempts: 3, backoffMs: 1, backoffMultiplier: 2, onRetry })
    expect(onRetry).toHaveBeenCalledWith(1, expect.any(Error))
  })

  it('throws if maxAttempts is 0', async () => {
    const fn = vi.fn()
    await expect(withRetry(fn, { maxAttempts: 0, backoffMs: 1, backoffMultiplier: 2 }))
      .rejects.toThrow('maxAttempts must be >= 1')
    expect(fn).not.toHaveBeenCalled()
  })
})
