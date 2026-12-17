import { ConditionalCheckFailedException, DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import type { Location, Trip } from './trips';

/**
 * Trips table. Key: tripId. GSI "by-status-deadline" (status, deadline) lets the
 * scheduler fetch only due trips. The conditional writes below are the database
 * side of the "exactly one alert" rule; test/trips.test.ts checks the same
 * conditions against an in-memory copy.
 */
const TABLE = process.env.TRIPS_TABLE!;
export const STATUS_INDEX = 'by-status-deadline';
const db = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } });

const failed = (e: unknown) =>
  e instanceof ConditionalCheckFailedException || (e as { name?: string }).name === 'ConditionalCheckFailedException';

export async function putTrip(trip: Trip) {
  await db.send(new PutCommand({ TableName: TABLE, Item: trip, ConditionExpression: 'attribute_not_exists(tripId)' }));
}

export async function getTrip(tripId: string): Promise<Trip | null> {
  const r = await db.send(new GetCommand({ TableName: TABLE, Key: { tripId }, ConsistentRead: true }));
  return (r.Item as Trip) ?? null;
}

/** Location/time update; with a new ETA, only while the trip is still active. Returns false if the condition failed. */
export async function saveCheckIn(
  tripId: string,
  c: { lastCheckIn: string; location: Location | null; eta?: string; deadline?: string },
  expiresAt?: number,
  appendTrail = true,
): Promise<boolean> {
  const sets = ['lastCheckIn = :t', 'checkIns = if_not_exists(checkIns, :zero) + :one'];
  const values: Record<string, unknown> = { ':t': c.lastCheckIn, ':zero': 0, ':one': 1 };
  if (c.location) {
    sets.push('lastKnownLocation = :loc');
    values[':loc'] = c.location;
    if (appendTrail) {
      sets.push('trail = list_append(if_not_exists(trail, :empty), :pt)');
      values[':empty'] = [];
      values[':pt'] = [c.location];
    }
  }
  let cond = '#s IN (:active, :alerting, :alerted)';
  values[':active'] = 'active';
  values[':alerting'] = 'alerting';
  values[':alerted'] = 'alerted';
  if (c.eta && c.deadline) {
    sets.push('eta = :eta', 'deadline = :dl', 'expires_at = :exp');
    Object.assign(values, { ':eta': c.eta, ':dl': c.deadline, ':exp': expiresAt });
    cond = '#s = :active';
    delete values[':alerting'];
    delete values[':alerted'];
  }
  try {
    await db.send(
      new UpdateCommand({
        TableName: TABLE, Key: { tripId },
        UpdateExpression: `SET ${sets.join(', ')}`,
        ConditionExpression: cond,
        ExpressionAttributeNames: { '#s': 'status' },
        ExpressionAttributeValues: values,
      }),
    );
    return true;
  } catch (e) {
    if (failed(e)) return false;
    throw e;
  }
}

/** End the trip. Returns the status it had before, or null if it had already ended. */
export async function markSafe(tripId: string, nowIso: string): Promise<Trip['status'] | null> {
  try {
    const r = await db.send(
      new UpdateCommand({
        TableName: TABLE, Key: { tripId },
        UpdateExpression: 'SET #s = :safe, endedAt = :t',
        ConditionExpression: '#s IN (:active, :alerting, :alerted)',
        ExpressionAttributeNames: { '#s': 'status' },
        ExpressionAttributeValues: { ':safe': 'safe', ':t': nowIso, ':active': 'active', ':alerting': 'alerting', ':alerted': 'alerted' },
        ReturnValues: 'ALL_OLD',
      }),
    );
    return (r.Attributes?.status as Trip['status']) ?? null;
  } catch (e) {
    if (failed(e)) return null;
    throw e;
  }
}

/** Active and alerting trips with deadline <= now (two small index queries) */
export async function queryDue(nowIso: string): Promise<Trip[]> {
  const out: Trip[] = [];
  for (const status of ['active', 'alerting']) {
    let startKey: Record<string, unknown> | undefined;
    do {
      const r = await db.send(
        new QueryCommand({
          TableName: TABLE, IndexName: STATUS_INDEX,
          KeyConditionExpression: '#s = :s AND deadline <= :now',
          ExpressionAttributeNames: { '#s': 'status' },
          ExpressionAttributeValues: { ':s': status, ':now': nowIso },
          ExclusiveStartKey: startKey,
        }),
      );
      out.push(...((r.Items ?? []) as Trip[]));
      startKey = r.LastEvaluatedKey;
    } while (startKey);
  }
  return out;
}

/** active (due) or stale alerting -> alerting, claimed now. Only one caller can win. */
export async function claim(tripId: string, nowIso: string, staleBeforeIso: string): Promise<boolean> {
  try {
    await db.send(
      new UpdateCommand({
        TableName: TABLE, Key: { tripId },
        UpdateExpression: 'SET #s = :alerting, alertClaimedAt = :now',
        ConditionExpression: '(#s = :active AND deadline <= :now) OR (#s = :alerting AND alertClaimedAt <= :stale)',
        ExpressionAttributeNames: { '#s': 'status' },
        ExpressionAttributeValues: { ':alerting': 'alerting', ':active': 'active', ':now': nowIso, ':stale': staleBeforeIso },
      }),
    );
    return true;
  } catch (e) {
    if (failed(e)) return false;
    throw e;
  }
}

export async function markAlerted(tripId: string, claimIso: string, result: string) {
  try {
    await db.send(
      new UpdateCommand({
        TableName: TABLE, Key: { tripId },
        UpdateExpression: 'SET #s = :alerted, alertedAt = :c, alertResult = :r',
        ConditionExpression: '#s = :alerting AND alertClaimedAt = :c',
        ExpressionAttributeNames: { '#s': 'status' },
        ExpressionAttributeValues: { ':alerted': 'alerted', ':alerting': 'alerting', ':c': claimIso, ':r': result },
      }),
    );
  } catch (e) {
    if (!failed(e)) throw e; // traveller pressed "I'm safe" meanwhile: their all-clear goes out, nothing to do
  }
}
