import { takeToken } from './communityStore';
import { fingerprint, hourWindow } from './reports';

/**
 * Per-network abuse limits for the endpoints that cause emails to be sent.
 * Only a hash of the network address is stored, and the counter deletes itself
 * after 2 hours. If the counter cannot be reached, the call is allowed: a
 * broken limiter must never stop a trip or an SOS.
 */
export const NETWORK_LIMITS = {
  tripsPerHour: 20, // trips started from one network address
  newContactsPerHour: 30, // first-time contact addresses (each gets an AWS confirmation email)
};

export async function withinLimit(kind: string, ip: string | undefined, limit: number, now = Date.now()): Promise<boolean> {
  if (!process.env.COMMUNITY_TABLE) return true;
  try {
    return await takeToken(`${kind}:${fingerprint('ip', ip ?? 'unknown')}`, hourWindow(now), limit, now);
  } catch (e) {
    console.warn('rate limit check skipped:', (e as Error).message);
    return true;
  }
}
