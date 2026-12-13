/** Clerk puts the human-readable explanation in `longMessage`; `message` is often just a title. */
export function clerkErrorMessage(err, fallback = 'Something went wrong. Please try again.') {
  const first = err?.errors?.[0];
  return first?.longMessage || first?.message || err?.longMessage || err?.message || fallback;
}

export function clerkErrorCode(err) {
  return err?.errors?.[0]?.code || err?.code || '';
}
