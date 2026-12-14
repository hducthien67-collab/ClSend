const QUOTA_COOLDOWN_KEY = 'clsend_fs_quota_cooldown_until';
const DEFAULT_QUOTA_COOLDOWN_MS = 15 * 60 * 1000; // 15 minutes pause on background writes when daily quota is exceeded

let memoryCooldownUntil = 0;

export function isQuotaExhaustedError(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    if (typeof err === 'string') {
      return /resource-exhausted|quota limit exceeded|free daily write units/i.test(err);
    }
    return false;
  }
  const anyErr = err as { code?: unknown; message?: unknown; toString?: () => string };
  const code = typeof anyErr.code === 'string' ? anyErr.code : '';
  const msg = typeof anyErr.message === 'string' ? anyErr.message : '';
  if (code === 'resource-exhausted' || code.endsWith('/resource-exhausted')) {
    return true;
  }
  return /resource-exhausted|quota limit exceeded|free daily write units/i.test(msg);
}

export function getFirestoreQuotaCooldownUntil(): number {
  let until = memoryCooldownUntil;
  try {
    if (typeof window !== 'undefined' && typeof sessionStorage !== 'undefined') {
      const raw = sessionStorage.getItem(QUOTA_COOLDOWN_KEY);
      if (raw) {
        const parsed = Number(raw);
        if (Number.isFinite(parsed) && parsed > until) {
          until = parsed;
          memoryCooldownUntil = parsed;
        }
      }
    }
  } catch {
    // ignore storage errors
  }
  return until;
}

export function isFirestoreQuotaCooldownActive(): boolean {
  const until = getFirestoreQuotaCooldownUntil();
  return until > Date.now();
}

export function triggerFirestoreQuotaCooldown(durationMs: number = DEFAULT_QUOTA_COOLDOWN_MS): void {
  const until = Date.now() + Math.max(60_000, durationMs);
  memoryCooldownUntil = until;
  try {
    if (typeof window !== 'undefined' && typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(QUOTA_COOLDOWN_KEY, String(until));
    }
  } catch {
    // ignore storage errors
  }
}

export function clearFirestoreQuotaCooldown(): void {
  memoryCooldownUntil = 0;
  try {
    if (typeof window !== 'undefined' && typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(QUOTA_COOLDOWN_KEY);
    }
  } catch {
    // ignore
  }
}

export function markFirestoreWriteError(err: unknown, durationMs?: number): boolean {
  if (isQuotaExhaustedError(err)) {
    triggerFirestoreQuotaCooldown(durationMs);
    return true;
  }
  return false;
}
