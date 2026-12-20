import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import type { AvalancheReading, ForecastSeries, RoadReport } from '../sources/types';
import type { WarningsRecord } from '../sources/sachetWarnings';
import type { NearbyRecord } from '../sources/nearby';
import type { RoadIncidentsRecord } from '../sources/roadIncidents';

/**
 * DynamoDB access. Table DistrictStatus:
 *   district (partition key) = slug, e.g. "lahaul-spiti"
 *   record   (sort key)      = "avalanche#<issue date>" | "roads#<date|demo>" | "forecast#latest" | "warnings#current" | "nearby#current"
 * Every item carries its source and a timestamp. Items with expires_at are
 * removed automatically by DynamoDB TTL.
 */

const TABLE = process.env.TABLE_NAME!;
const db = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
  marshallOptions: { removeUndefinedValues: true },
});

const DAY_S = 24 * 60 * 60;
const epoch = (iso: string) => Math.floor(Date.parse(iso) / 1000);

export interface DistrictRecords {
  avalanche: AvalancheReading[];
  roads: RoadReport[];
  forecast: ForecastSeries | null;
  warnings?: WarningsRecord | null;
  nearby?: NearbyRecord | null;
  incidents?: RoadIncidentsRecord | null;
}

export async function loadDistrict(slug: string): Promise<DistrictRecords> {
  const out: DistrictRecords = { avalanche: [], roads: [], forecast: null, warnings: null, nearby: null, incidents: null };
  let startKey: Record<string, unknown> | undefined;
  do {
    const res = await db.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'district = :d',
        ExpressionAttributeValues: { ':d': slug },
        ExclusiveStartKey: startKey,
      }),
    );
    for (const item of res.Items ?? []) {
      const rec = String(item.record);
      if (rec.startsWith('avalanche#')) out.avalanche.push(item.data as AvalancheReading);
      else if (rec.startsWith('roads#')) out.roads.push(item.data as RoadReport);
      else if (rec === 'forecast#latest') out.forecast = item.data as ForecastSeries;
      else if (rec === 'warnings#current') out.warnings = item.data as WarningsRecord;
      else if (rec === 'nearby#current') out.nearby = item.data as NearbyRecord;
      else if (rec === 'incidents#current') out.incidents = item.data as RoadIncidentsRecord;
    }
    startKey = res.LastEvaluatedKey;
  } while (startKey);
  return out;
}

export async function hasRecord(slug: string, record: string): Promise<boolean> {
  const res = await db.send(new GetCommand({ TableName: TABLE, Key: { district: slug, record } }));
  return Boolean(res.Item);
}

export async function saveAvalanche(slug: string, issueDate: string, reading: AvalancheReading) {
  await db.send(
    new PutCommand({
      TableName: TABLE,
      Item: {
        district: slug,
        record: `avalanche#${issueDate}`,
        data: reading,
        expires_at: epoch(reading.valid_until) + 30 * DAY_S,
      },
    }),
  );
}

export async function saveRoads(report: RoadReport) {
  await db.send(
    new PutCommand({
      TableName: TABLE,
      Item: {
        district: report.district,
        record: `roads#${report.date}`,
        data: report,
        // demo scenarios stay until replaced; real reports expire after 30 days
        expires_at: report.demo_data ? undefined : epoch(report.as_of) + 30 * DAY_S,
      },
    }),
  );
}

export async function saveForecast(slug: string, series: ForecastSeries) {
  await db.send(
    new PutCommand({
      TableName: TABLE,
      Item: { district: slug, record: 'forecast#latest', data: series },
    }),
  );
}

/** Official weather warnings for one district, replaced every ingest; gone after 36 h if ingest stops. */
export async function saveWarnings(slug: string, rec: WarningsRecord) {
  await db.send(
    new PutCommand({
      TableName: TABLE,
      Item: { district: slug, record: 'warnings#current', data: rec, expires_at: epoch(rec.fetched_at) + 36 * 60 * 60 },
    }),
  );
}

/** Nearest help for one district; refreshed weekly, kept 30 days if the refresh stops. */
export async function saveNearby(slug: string, rec: NearbyRecord) {
  await db.send(
    new PutCommand({
      TableName: TABLE,
      Item: { district: slug, record: 'nearby#current', data: rec, expires_at: epoch(rec.fetched_at) + 30 * DAY_S },
    }),
  );
}

/** Live road incidents for one district; refreshed hourly, dropped after 3 hours if the refresh stops. */
export async function saveIncidents(slug: string, rec: RoadIncidentsRecord) {
  await db.send(
    new PutCommand({
      TableName: TABLE,
      Item: { district: slug, record: 'incidents#current', data: rec, expires_at: epoch(rec.fetched_at) + 3 * 60 * 60 },
    }),
  );
}

/** When the stored nearby list was fetched, or null if there is none */
export async function nearbyFetchedAt(slug: string): Promise<string | null> {
  const res = await db.send(new GetCommand({ TableName: TABLE, Key: { district: slug, record: 'nearby#current' } }));
  return (res.Item?.data as NearbyRecord | undefined)?.fetched_at ?? null;
}

/** The last stored weather warnings for one district, or null */
export async function loadWarnings(slug: string): Promise<WarningsRecord | null> {
  const res = await db.send(new GetCommand({ TableName: TABLE, Key: { district: slug, record: 'warnings#current' } }));
  return (res.Item?.data as WarningsRecord | undefined) ?? null;
}
