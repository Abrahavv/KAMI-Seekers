import { runKamiAudit } from '../lib/verdict.mjs';
import { verifyHoldChallenge } from '../lib/riskMath.mjs';
import { checkRateLimit } from '../lib/rateLimit.mjs';
import { applyApiHeaders, readBoundedJsonBody, sendSanitizedError } from '../lib/httpSecurity.mjs';

/**
 * Server-Enforced Pre-Sign Attestation Gate (POST /api/attest)
 * Re-evaluates the token fresh on the server and enforces HTTP 403 Forbidden if:
 *  1) The token is in fail-closed VETO (honeypot, dead pool < $1K, missing price/security feed), OR
 *  2) The token is RED (< 45/100) and EITHER antiImpulseUnlocked !== true OR the server-signed
 *     HMAC holdChallenge has not aged >= 3,000 ms (preventing forged client-boolean bypasses).
 */
export default async function handler(req, res) {
  applyApiHeaders(res, 'no-store');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.end(JSON.stringify({ error: 'Method Not Allowed. Use POST /api/attest' }));
    return;
  }

  if (checkRateLimit(req, 'attest', 30)) {
    res.statusCode = 429;
    res.setHeader('Retry-After', '60');
    res.end(JSON.stringify({ error: 'Rate limit exceeded. Please wait a moment.' }));
    return;
  }

  try {
    const body = await readBoundedJsonBody(req);
    const mint = String(body.mint || body.q || '').trim();
    if (!mint) {
      res.statusCode = 400;
      res.end(JSON.stringify({ error: 'Missing required field "mint"' }));
      return;
    }

    const verdict = await runKamiAudit(mint, body.amount ?? 100);

    if (verdict.veto) {
      res.statusCode = 403;
      res.end(JSON.stringify({
        allowed: false,
        code: verdict.vetoCode || 'VETO_FAIL_CLOSED',
        error: `Blocked by KAMI Fail-Closed Gate (${verdict.vetoCode}): unsafe or unverified pool.`,
        score: verdict.score,
        tier: verdict.tier
      }));
      return;
    }

    if (verdict.tier === 'RED') {
      if (body.antiImpulseUnlocked !== true) {
        res.statusCode = 403;
        res.end(JSON.stringify({
          allowed: false,
          code: 'ANTI_IMPULSE_LOCK_REQUIRED',
          error: 'Blocked by KAMI Gate: complete the 3-second Anti-Impulse Hold to sign high-risk RED tokens.',
          score: verdict.score,
          tier: verdict.tier
        }));
        return;
      }

      const challengeCheck = verifyHoldChallenge(
        body.holdChallenge,
        verdict.mint,
        verdict.amountUsd
      );
      if (!challengeCheck.valid) {
        res.statusCode = 403;
        res.end(JSON.stringify({
          allowed: false,
          code: 'ANTI_IMPULSE_CHALLENGE_REJECTED',
          error: `Blocked by KAMI Server Gate: ${challengeCheck.reason}`,
          score: verdict.score,
          tier: verdict.tier
        }));
        return;
      }
    }

    res.statusCode = 200;
    res.end(JSON.stringify({
      allowed: true,
      mint: verdict.mint,
      symbol: verdict.symbol,
      score: verdict.score,
      tier: verdict.tier,
      amountUsd: verdict.amountUsd,
      execution: verdict.execution,
      digest: verdict.attestation.digest,
      memoText: verdict.attestation.memoText,
      attribution: verdict.attribution
    }));
  } catch (err) {
    sendSanitizedError(res, err, 'Attestation service temporarily unavailable');
  }
}
