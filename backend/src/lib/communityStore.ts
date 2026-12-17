import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DeleteCommand, DynamoDBDocumentClient, PutCommand, QueryCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import type { Report } from './reports';

/**
 * One table for the community features (crowd reports and route alerts).
 * Key pk + sk:
 *   report#<district>  <at>#<id>       a crowd report (deleted after 7 days)
 *   limit#<hash>       <hour>          a rate-limit counter (deleted after 2 hours)
 *   watch#<district>   sub#<id>        an email subscription to verdict changes
 *   watch#<district>   state           the last verdict the alert checker saw
 */
const TABLE = process.env.COMMUNITY_TABLE!;
const db = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } });

// ---------- crowd reports ----------
export async function putReport(r: Report) {
  await db.send(new PutCommand({ TableName: TABLE, Item: { pk: `report#${r.district}`, sk: `${r.at}#${r.id}`, ...r } }));
}

export async function listReports(district: string, sinceIso: string, limit = 50): Promise<Report[]> {
  const r = await db.send(new QueryCommand({
    TableName: TABLE,
    KeyConditionExpression: 'pk = :pk AND sk >= :since',
    ExpressionAttributeValues: { ':pk': `report#${district}`, ':since': sinceIso },
    ScanIndexForward: false,
    Limit: limit,
  }));
  return (r.Items ?? []) as Report[];
}

/**
 * Count one use against a limit. Returns false when the limit is already used up.
 * The counter row deletes itself 2 hours later.
 */
export async function takeToken(key: string, window: string, limit: number, now: number): Promise<boolean> {
  try {
    await db.send(new UpdateCommand({
      TableName: TABLE,
      Key: { pk: `limit#${key}`, sk: window },
      UpdateExpression: 'ADD n :one SET expires_at = :exp',
      ConditionExpression: 'attribute_not_exists(n) OR n < :limit',
      ExpressionAttributeValues: { ':one': 1, ':limit': limit, ':exp': Math.floor(now / 1000) + 7200 },
    }));
    return true;
  } catch (e) {
    if ((e as { name?: string }).name === 'ConditionalCheckFailedException') return false;
    throw e;
  }
}

// ---------- route alerts ----------
export interface Watch {
  pk: string; // watch#<district>
  sk: string; // sub#<id>
  id: string;
  district: string;
  email: string;
  route: string | null; // route name when the subscription covers a whole route
  offKey: string; // secret in the unsubscribe link; only ever sent to this email
  api_base: string; // https://<api host>, for the unsubscribe link
  created_at: string;
}

export interface WatchState {
  pk: string;
  sk: 'state';
  verdict: string;
  at: string;
}

export async function putWatch(w: Omit<Watch, 'pk' | 'sk'>) {
  await db.send(new PutCommand({ TableName: TABLE, Item: { pk: `watch#${w.district}`, sk: `sub#${w.id}`, ...w } }));
}

/** All subscriptions for a district, plus the last verdict the checker saw. */
export async function loadWatches(district: string): Promise<{ watches: Watch[]; state: WatchState | null }> {
  const items: Record<string, unknown>[] = [];
  let start: Record<string, unknown> | undefined;
  do {
    const r = await db.send(new QueryCommand({
      TableName: TABLE,
      KeyConditionExpression: 'pk = :pk',
      ExpressionAttributeValues: { ':pk': `watch#${district}` },
      ExclusiveStartKey: start,
    }));
    items.push(...(r.Items ?? []));
    start = r.LastEvaluatedKey;
  } while (start);
  return {
    watches: items.filter((i) => String(i.sk).startsWith('sub#')) as unknown as Watch[],
    state: (items.find((i) => i.sk === 'state') as unknown as WatchState) ?? null,
  };
}

export async function saveWatchState(district: string, verdict: string, at: string) {
  await db.send(new PutCommand({ TableName: TABLE, Item: { pk: `watch#${district}`, sk: 'state', verdict, at } }));
}

/** Delete a subscription only if the unsubscribe key matches. Returns false if nothing matched. */
export async function deleteWatch(district: string, id: string, offKey: string): Promise<boolean> {
  try {
    await db.send(new DeleteCommand({
      TableName: TABLE,
      Key: { pk: `watch#${district}`, sk: `sub#${id}` },
      ConditionExpression: 'offKey = :k',
      ExpressionAttributeValues: { ':k': offKey },
    }));
    return true;
  } catch (e) {
    if ((e as { name?: string }).name === 'ConditionalCheckFailedException') return false;
    throw e;
  }
}
