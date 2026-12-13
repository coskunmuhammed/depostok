import crypto from 'crypto';

interface RateLimitEntry {
  count: number;
  resetTime: number;
}

const attemptsMap = new Map<string, RateLimitEntry>();

// Cleanup stale entries every 5 minutes
if (typeof setInterval !== 'undefined') {
  setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of attemptsMap.entries()) {
      if (now > entry.resetTime) {
        attemptsMap.delete(key);
      }
    }
  }, 5 * 60 * 1000);
}

/**
 * Hash raw key (e.g. IP + email) to avoid storing PII in memory
 */
export function hashRateLimitKey(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey.trim().toLowerCase()).digest('hex');
}

/**
 * The client address as vouched for by our own proxies, or undefined. Anyone can write X-Forwarded-For,
 * so only the entry appended by the outermost of TRUSTED_PROXY_HOPS proxies is believed.
 */
export function extractClientIp(headers: Headers): string | undefined {
  const hops = Number(process.env.TRUSTED_PROXY_HOPS ?? 0);
  if (!Number.isInteger(hops) || hops < 1) return undefined;
  const chain = (headers.get('x-forwarded-for') ?? '').split(',').map((ip) => ip.trim()).filter(Boolean);
  return chain[chain.length - hops];
}

export function checkRateLimit(
  rawKey: string,
  maxAttempts = 5,
  windowMs = 15 * 60 * 1000
): { allowed: boolean; remaining: number; resetInMs: number } {
  if (process.env.NODE_ENV === 'development') {
    return { allowed: true, remaining: 999, resetInMs: 0 };
  }

  const hashedKey = hashRateLimitKey(rawKey);
  const now = Date.now();
  const entry = attemptsMap.get(hashedKey);

  if (!entry || now > entry.resetTime) {
    attemptsMap.set(hashedKey, { count: 1, resetTime: now + windowMs });
    return { allowed: true, remaining: maxAttempts - 1, resetInMs: windowMs };
  }

  if (entry.count >= maxAttempts) {
    return { allowed: false, remaining: 0, resetInMs: entry.resetTime - now };
  }

  entry.count += 1;
  return { allowed: true, remaining: maxAttempts - entry.count, resetInMs: entry.resetTime - now };
}

export function clearRateLimit(rawKey: string) {
  const hashedKey = hashRateLimitKey(rawKey);
  attemptsMap.delete(hashedKey);
}

export function clearAllRateLimits() {
  attemptsMap.clear();
}

