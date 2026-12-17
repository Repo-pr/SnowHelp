import { ListSubscriptionsByTopicCommand, PublishCommand, SNSClient, SubscribeCommand } from '@aws-sdk/client-sns';

/**
 * Email alerts through one SNS topic. Each contact's email subscribes ONCE,
 * with a filter policy {"contact": ["their@email"]}, so:
 *  - they confirm one AWS email the first time, and it then works for every trip;
 *  - a message published with attribute contact=<email> reaches only that person.
 * Unconfirmed contacts receive nothing (an AWS rule we cannot bypass), so the app
 * shows each contact's confirmation state.
 *
 * SMS is not used: the AWS organisation this account belongs to denies SMS
 * (an explicit deny in its service control policy). Phone numbers are kept for
 * the app's own "send SMS" button, which uses the phone's SMS app.
 */
const TOPIC = process.env.ALERT_TOPIC_ARN!;
const sns = new SNSClient({});

/** Run `fn` over items, at most `n` at a time (SNS calls are quick but there can be many contacts) */
async function eachLimited<T>(items: T[], n: number, fn: (x: T) => Promise<void>) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) await fn(items[i++]);
  }));
}

export type ContactState = 'confirmed' | 'pending' | 'not_subscribed';

async function subscriptions(): Promise<Map<string, string>> {
  const out = new Map<string, string>(); // email -> SubscriptionArn ("PendingConfirmation" if pending)
  let next: string | undefined;
  do {
    const r = await sns.send(new ListSubscriptionsByTopicCommand({ TopicArn: TOPIC, NextToken: next }));
    for (const s of r.Subscriptions ?? []) {
      if (s.Protocol !== 'email' || !s.Endpoint) continue;
      const email = s.Endpoint.toLowerCase();
      // prefer a confirmed subscription if there are several
      if (!out.has(email) || out.get(email) === 'PendingConfirmation') out.set(email, s.SubscriptionArn ?? '');
    }
    next = r.NextToken;
  } while (next);
  return out;
}

const stateOf = (arn: string | undefined): ContactState =>
  !arn ? 'not_subscribed' : arn.startsWith('arn:') ? 'confirmed' : 'pending';

export async function contactStates(emails: string[]): Promise<Record<string, ContactState>> {
  const subs = await subscriptions();
  return Object.fromEntries(emails.map((e) => [e, stateOf(subs.get(e))]));
}

/** Subscribe any contact who is not confirmed yet (AWS sends them a confirmation email). */
export async function ensureSubscribed(emails: string[]): Promise<Record<string, ContactState>> {
  const subs = await subscriptions();
  const out: Record<string, ContactState> = {};
  await eachLimited(emails, 5, async (email) => {
    const state = stateOf(subs.get(email));
    if (state === 'confirmed') {
      out[email] = state;
      return;
    }
    await sns.send(
      new SubscribeCommand({
        TopicArn: TOPIC, Protocol: 'email', Endpoint: email,
        Attributes: { FilterPolicy: JSON.stringify({ contact: [email] }) },
      }),
    );
    out[email] = 'pending';
  });
  return Object.fromEntries(emails.map((e) => [e, out[e]]));
}

/** Send one message to each contact. Returns a short summary for the trip record. */
export async function emailContacts(emails: string[], msg: { subject: string; body: string }): Promise<string> {
  const states = await contactStates(emails);
  await eachLimited(emails, 5, async (email) => {
    await sns.send(
      new PublishCommand({
        TopicArn: TOPIC, Subject: msg.subject, Message: msg.body,
        MessageAttributes: { contact: { DataType: 'String', StringValue: email } },
      }),
    );
  });
  const confirmed = emails.filter((e) => states[e] === 'confirmed').length;
  return `published to ${emails.length} contact(s); ${confirmed} confirmed at send time`;
}
