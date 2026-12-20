/**
 * GET /api/overview: the home screen's bulletin. Built only from the same records as
 * /api/status (DGRE avalanche bulletins, NDMA SACHET warnings, labelled demo roads), so it
 * adds no new source and invents nothing.
 */
type S = {
  slug?: string; district: string; state: string; verdict: string; headline: string; demo_data?: boolean;
  avalanche: { danger_level: number; level: string; above_m: number | null; issued_at?: string; bulletin_id?: string; url?: string; source?: string; assumed_from?: string } | null;
  weather_warnings?: { items: { headline: string; sender: string; severity: string | null; expires: string; url: string; event: string }[] } | null;
};

export function overviewOf(statuses: (S & { slug?: string })[], nowIso: string) {
  const districts = statuses.map((s) => ({
    slug: s.slug ?? null,
    name: s.district,
    state: s.state,
    verdict: s.verdict,
    headline: s.headline,
    avalanche_level: s.avalanche?.danger_level ?? null,
    avalanche_label: s.avalanche?.level ?? null,
    avalanche_issued_at: s.avalanche?.issued_at ?? null,
    avalanche_carried: !!s.avalanche?.assumed_from,
    warnings: s.weather_warnings?.items.length ?? 0,
  }));
  // Newest avalanche bulletin seen across the districts
  const av = statuses.map((s) => s.avalanche).filter((a): a is NonNullable<S['avalanche']> => !!a && !!a.issued_at)
    .sort((a, b) => Date.parse(b.issued_at!) - Date.parse(a.issued_at!))[0];
  const seen = new Set<string>();
  const warnings = statuses.flatMap((s) => (s.weather_warnings?.items ?? []).map((w) => ({ ...w, district: s.district })))
    .filter((w) => (seen.has(w.headline) ? false : (seen.add(w.headline), true)))
    .sort((a, b) => Date.parse(a.expires) - Date.parse(b.expires))
    .slice(0, 8)
    .map((w) => ({ district: w.district, event: w.event, headline: w.headline, sender: w.sender, severity: w.severity, expires: w.expires, url: w.url }));
  return {
    as_of: nowIso,
    districts,
    avalanche_bulletin: av
      ? {
          issued_at: av.issued_at, bulletin_id: av.bulletin_id ?? null, url: av.url ?? null, source: av.source ?? 'DGRE',
          // Which districts this newest issue covers, and which still use an older one (carried over)
          covers: districts.filter((d) => d.avalanche_issued_at === av.issued_at).map((d) => d.name),
          older: districts.filter((d) => d.avalanche_issued_at && d.avalanche_issued_at !== av.issued_at)
            .map((d) => ({ name: d.name, issued_at: d.avalanche_issued_at!, carried: d.avalanche_carried })),
        }
      : null,
    elevated_avalanche: districts.filter((d) => (d.avalanche_level ?? 0) >= 2).map((d) => ({ name: d.name, level: d.avalanche_level, label: d.avalanche_label })),
    warnings,
    demo_roads: statuses.some((s) => s.demo_data),
  };
}
