import { emailContacts } from '../lib/alerts';
import { claim, markAlerted, queryDue } from '../lib/tripStore';
import { alertMessage, processDueTrips } from '../lib/trips';

/** Every 5 minutes (EventBridge): alert contacts of trips past eta + grace. Exactly once per trip. */
export async function handler() {
  const result = await processDueTrips(
    {
      queryDue,
      claim,
      send: (trip, nowIso) => emailContacts(trip.contacts.map((c) => c.email), alertMessage(trip, nowIso, process.env.APP_URL)),
      markAlerted,
      log: (m) => console.warn(m),
    },
    Date.now(),
  );
  if (result.sent.length || result.skipped.length) console.log(JSON.stringify(result));
  return result;
}
