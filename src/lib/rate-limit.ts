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
 * Extract client IP safely handling reverse proxy headers
 */
export function extractClientIp(headers: Headers): string {
  const forwardedFor = headers.get('x-forwarded-for');
  if (forwardedFor) {
    const ips = forwardedFor.split(',').map((ip) => ip.trim());
    return ips[0] || '127.0.0.1'; // First IP in X-Forwarded-For represents the client
  }
  const realIp = headers.get('x-real-ip');
  if (realIp) {
    return realIp.trim();
  }
  const cfConnectingIp = headers.get('cf-connecting-ip');
  if (cfConnectingIp) {
    return cfConnectingIp.trim();
  }
  return '127.0.0.1';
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

