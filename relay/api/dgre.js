/**
 * SnowHelp DGRE relay. Runs on Vercel in Mumbai (bom1).
 *
 * Why: drdo.gov.in refuses connections from outside India, and SnowHelp's AWS
 * account only runs in Sydney. The hourly AWS job asks this relay for DGRE's
 * bulletin page and PDF; the relay fetches them unchanged and passes them on.
 *
 * It only fetches DGRE's avalanche bulletin pages and PDFs on drdo.gov.in,
 * so it can't be used as an open proxy.
 *
 *   GET /api/dgre                 -> {"ok":true,"region":"bom1"}  (health check)
 *   GET /api/dgre?url=<drdo link> -> the page or PDF, unchanged
 */
const HOSTS = new Set(['drdo.gov.in', 'www.drdo.gov.in']);

export function allowed(raw) {
  let u;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || !HOSTS.has(u.hostname) || u.username || u.port) return null;
  const pdf = u.pathname.startsWith('/drdo/sites/default/files/') && /\.pdf$/i.test(u.pathname) && !u.search;
  const listing = /^\/drdo\/en\/documents\/avalanche-warning-bulletin(-archive)?$/.test(u.pathname) && /^(\?page=\d{1,3})?$/.test(u.search);
  return pdf || listing ? u : null;
}

export async function GET(request) {
  const raw = new URL(request.url).searchParams.get('url');
  if (!raw) return Response.json({ ok: true, region: process.env.VERCEL_REGION ?? 'unknown' });
  const target = allowed(raw);
  if (!target) return Response.json({ error: 'Only DGRE avalanche bulletin pages and PDFs on drdo.gov.in' }, { status: 400 });
  try {
    const res = await fetch(target, {
      headers: { 'user-agent': 'SnowHelp-relay/0.1 (winter road-safety hackathon project)' },
      signal: AbortSignal.timeout(25_000),
    });
    return new Response(await res.arrayBuffer(), {
      status: res.status,
      headers: {
        'content-type': res.headers.get('content-type') ?? 'application/octet-stream',
        'cache-control': res.ok ? 's-maxage=600' : 'no-store',
      },
    });
  } catch (err) {
    return Response.json({ error: `drdo.gov.in did not answer: ${err.message}` }, { status: 502 });
  }
}
