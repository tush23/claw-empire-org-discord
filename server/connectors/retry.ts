export interface RetryOptions {
  maxAttempts: number
  backoffMs: number
  backoffMultiplier: number
  onRetry?: (attempt: number, error: Error) => void
}

function isRetryable(error: unknown): boolean {
  if (error && typeof error === 'object' && 'statusCode' in error) {
    const status = (error as { statusCode: number }).statusCode
    return [429, 500, 502, 503, 504].includes(status)
  }
  // Network errors (ECONNRESET, ETIMEDOUT, etc.)
  if (error instanceof Error && ['ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND'].includes((error as NodeJS.ErrnoException).code ?? '')) {
    return true
  }
  return false
}

function getDelayMs(error: unknown, options: RetryOptions, attempt: number): number {
  if (error && typeof error === 'object' && 'retryAfter' in error) {
    const retryAfter = (error as { retryAfter: number }).retryAfter
    if (typeof retryAfter === 'number' && retryAfter > 0) {
      return retryAfter * 1000
    }
  }
  return options.backoffMs * Math.pow(options.backoffMultiplier, attempt - 1)
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

export async function withRetry<T>(fn: () => Promise<T>, options: RetryOptions): Promise<T> {
  if (options.maxAttempts < 1) throw new Error('maxAttempts must be >= 1')
  let lastError: Error = new Error('unknown')
  for (let attempt = 1; attempt <= options.maxAttempts; attempt++) {
    try {
      return await fn()
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error))
      if (!isRetryable(error) || attempt === options.maxAttempts) {
        throw error
      }
      options.onRetry?.(attempt, lastError)
      const delay = getDelayMs(error, options, attempt)
      await sleep(delay)
    }
  }
  throw lastError
}
