/**
 * SnowHelp DGRE relay. Runs on Vercel in Mumbai (bom1).
 *
 * Why: drdo.gov.in refuses connections from outside India, and SnowHelp's AWS
 * account only runs in Sydney. The hourly AWS job asks this relay for DGRE's
 * bulletin page and PDF; the relay fetches them unchanged and passes them on.
 *
 * It only fetches DRDO's own pages and PDFs (drdo.gov.in and its Hindi domain),
 * so it can't be used as an open proxy.
 *
 *   GET /api/dgre                 -> {"ok":true,"region":"bom1"}  (health check)
 *   GET /api/dgre?url=<drdo link> -> the page or PDF, unchanged
 */
// drdo.gov.in and DRDO's Hindi domain डीआरडीओ.रक्षा.भारत (punycode)
const HOSTS = new Set(['drdo.gov.in', 'www.drdo.gov.in', 'xn--m1b0a2bb8esed.xn--11b7cb3a6a.xn--h2brj9c']);

export function allowed(raw) {
  let u;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || !HOSTS.has(u.hostname) || u.username || u.port) return null;
  const pdf = u.pathname.startsWith('/drdo/sites/default/files/') && /\.pdf$/i.test(u.pathname) && !u.search;
  // DGRE's bulletin list, and a bulletin's own page that its "View" link may open
  const listing = /^\/drdo\/(en|hi)\/[a-z0-9/_-]{1,120}$/.test(u.pathname) && /^(\?page=\d{1,3})?$/.test(u.search);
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
