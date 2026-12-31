import { ApiError } from "@/lib/errors";
import { digest } from "@/lib/auth-credentials";
import { prisma } from "@/lib/prisma";

// Postgres serializes conflicts for each bucket across all application instances.
// The WHERE clause prevents rejected attempts from extending a lock indefinitely.
export async function throttle(name: string, max: number, seconds: number) {
  const key = digest("rate", name);
  const touched = await prisma.$executeRaw`
    INSERT INTO auth_rate_limits ("key", "count", expires_at)
    VALUES (${key}, 1, NOW() + ${seconds} * INTERVAL '1 second')
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN auth_rate_limits.expires_at <= NOW()
                  THEN 1 ELSE auth_rate_limits."count" + 1 END,
      expires_at = CASE WHEN auth_rate_limits.expires_at <= NOW()
                     THEN EXCLUDED.expires_at ELSE auth_rate_limits.expires_at END
    WHERE auth_rate_limits.expires_at <= NOW() OR auth_rate_limits."count" < ${max}`;
  if (!touched) {
    throw new ApiError(429, "AUTH_RATE_LIMIT", "Terlalu banyak permintaan. Coba lagi nanti.");
  }
}
