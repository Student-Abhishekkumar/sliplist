/** Convert unknown thrown values into a safe, short user-facing message. */
export function getErrorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (error instanceof Error) {
    const message = error.message.trim();
    if (message.length > 0) return message;
  }
  if (typeof error === 'string' && error.trim().length > 0) return error.trim();
  return fallback;
}

/** Development-only logging that never throws if console is unavailable. */
export function logWarning(scope: string, error: unknown): void {
  try {
    console.warn(`[SlipList] ${scope}`, error);
  } catch {
    // Logging must never crash the app.
  }
}
