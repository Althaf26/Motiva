import { createRemoteJWKSet, jwtVerify } from 'jose';
import { ApiError } from '@/lib/errors';
import { googleProfile } from '@/lib/auth-input';

const productionKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'), {
  timeoutDuration: 5000, cooldownDuration: 30_000,
});
let fixture: { url: string; keys: ReturnType<typeof createRemoteJWKSet> } | undefined;

function keySet() {
  const url = process.env.RIDER_GOOGLE_MOCK_JWKS;
  const app = process.env.APP_URL;
  if (process.env.NODE_ENV === 'production' || process.env.OTP_DEV_MODE !== 'true' ||
      !url || !app || ![url, app].every(value => URL.canParse(value) &&
        new URL(value).protocol === 'http:' && new URL(value).hostname === '127.0.0.1')) return productionKeys;
  if (fixture?.url !== url) fixture = { url, keys: createRemoteJWKSet(new URL(url), { timeoutDuration: 5000 }) };
  return fixture.keys;
}

export async function verifyGoogleCredential(idToken: string, fresh = false) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) throw new ApiError(503, 'GOOGLE_CONFIG', 'Login Google belum dikonfigurasi.');
  try {
    const { payload } = await jwtVerify(idToken, keySet(), {
      algorithms: ['RS256'], issuer: ['https://accounts.google.com', 'accounts.google.com'],
      audience: clientId, requiredClaims: ['sub', 'iat', 'exp', 'email', 'email_verified'],
      ...(fresh && { maxTokenAge: '5m' }),
    });
    const profile = googleProfile.parse(payload);
    if (profile.azp && profile.azp !== clientId) throw new Error();
    return profile;
  } catch {
    throw new ApiError(401, 'INVALID_GOOGLE_TOKEN', 'Identitas Google tidak dapat diverifikasi.');
  }
}
