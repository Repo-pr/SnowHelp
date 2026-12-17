import { emailContacts } from '../lib/alerts';
import { loadWatches, saveWatchState } from '../lib/communityStore';
import { DISTRICTS } from '../lib/districts';
import { buildStatus } from '../lib/status';
import { loadDistrict } from '../lib/store';
import { todayIst } from '../lib/time';
import { alertMessage, unsubscribeUrl, verdictChange, type Verdict } from '../lib/watch';

/**
 * Every 15 minutes: work out today's verdict for each district, compare it with
 * the last one seen, and email subscribers when it changed (route alerts, feature 14).
 * The verdict comes from the same code as /api/status, so the email matches the app.
 * One district failing does not stop the others.
 */
export async function handler(): Promise<string[]> {
  if (process.env.WATCH_ENABLED !== 'on') return ['route alerts are switched off'];
  const log: string[] = [];
  const date = todayIst();
  for (const d of DISTRICTS) {
    try {
      const status = buildStatus(d, date, await loadDistrict(d.slug));
      const { watches, state } = await loadWatches(d.slug);
      const current = status.verdict as Verdict;
      const change = verdictChange(state?.verdict ?? null, current);
      if (change.save) await saveWatchState(d.slug, current, status.as_of);
      if (!change.alert) {
        log.push(`${d.slug}: ${current} (no change)`);
        continue;
      }
      let sent = 0;
      for (const w of watches) {
        const msg = alertMessage(
          { district: d.name, from: state!.verdict as Verdict, to: current, headline: status.headline, demo: status.demo_data },
          w.route, process.env.APP_URL ?? '', unsubscribeUrl(w.api_base, w.id, w.offKey),
        );
        await emailContacts([w.email], msg);
        sent++;
      }
      log.push(`${d.slug}: ${state!.verdict} -> ${current}, ${sent} alert(s)`);
    } catch (e) {
      console.error(d.slug, e);
      log.push(`${d.slug}: failed (${(e as Error).message})`);
    }
  }
  console.log(log.join('\n'));
  return log;
}
