import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import type { Distress } from './distress';

const TABLE = process.env.DISTRESS_TABLE!;
const db = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } });

/** Store once. Returns false if this id was already received (a retry). */
export async function putDistressOnce(d: Distress): Promise<boolean> {
  try {
    await db.send(new PutCommand({ TableName: TABLE, Item: d, ConditionExpression: 'attribute_not_exists(id)' }));
    return true;
  } catch (e) {
    if ((e as { name?: string }).name === 'ConditionalCheckFailedException') return false;
    throw e;
  }
}

export async function getDistress(id: string): Promise<Distress | null> {
  const r = await db.send(new GetCommand({ TableName: TABLE, Key: { id }, ConsistentRead: true }));
  return (r.Item as Distress) ?? null;
}

export async function setNotifyResult(id: string, result: string) {
  await db.send(new UpdateCommand({
    TableName: TABLE, Key: { id },
    UpdateExpression: 'SET notifyResult = :r',
    ExpressionAttributeValues: { ':r': result },
  }));
}

/** Remember the sender's key hash if none is stored yet (a relayed copy may have arrived first). */
export async function setKeyIfMissing(id: string, keyHash: string) {
  try {
    await db.send(new UpdateCommand({
      TableName: TABLE, Key: { id },
      UpdateExpression: 'SET keyHash = :k',
      ConditionExpression: 'attribute_exists(id) AND attribute_not_exists(keyHash)',
      ExpressionAttributeValues: { ':k': keyHash },
    }));
  } catch (e) {
    if ((e as { name?: string }).name !== 'ConditionalCheckFailedException') throw e;
  }
}

export async function setContacts(id: string, contacts: string[]) {
  await db.send(new UpdateCommand({
    TableName: TABLE, Key: { id },
    UpdateExpression: 'SET contacts = :c',
    ExpressionAttributeValues: { ':c': contacts },
  }));
}

export async function setCancelled(id: string, at: string) {
  await db.send(new UpdateCommand({
    TableName: TABLE, Key: { id },
    UpdateExpression: 'SET cancelledAt = if_not_exists(cancelledAt, :t)',
    ExpressionAttributeValues: { ':t': at },
  }));
}
