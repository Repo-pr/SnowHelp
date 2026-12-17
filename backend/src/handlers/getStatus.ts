import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand } from '@aws-sdk/lib-dynamodb';
import { isValidDate, isValidSlug, nowIst, todayIst } from '../lib/time';

const TABLE_NAME = process.env.TABLE_NAME!;
const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));

function json(statusCode: number, body: unknown): APIGatewayProxyResultV2 {
  return {
    statusCode,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
    body: JSON.stringify(body),
  };
}

/**
 * GET /api/status?district=<slug>&date=<YYYY-MM-DD>
 *
 * Phase 1, step 2 placeholder: validates input and looks the district up,
 * but always answers `unknown` because the verdict engine (step 4) and the
 * source adapters (step 3) are not wired in yet. It never guesses.
 */
export async function handler(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> {
  const slug = event.queryStringParameters?.district?.trim().toLowerCase();
  const date = event.queryStringParameters?.date ?? todayIst();

  if (!slug || !isValidSlug(slug)) {
    return json(400, { error: 'Query parameter "district" is required, e.g. ?district=lahaul-spiti' });
  }
  if (!isValidDate(date)) {
    return json(400, { error: 'Query parameter "date" must look like YYYY-MM-DD' });
  }

  const meta = await db.send(
    new GetCommand({ TableName: TABLE_NAME, Key: { district: slug, record: 'meta' } }),
  );
  if (!meta.Item) {
    return json(404, { error: `Unknown district "${slug}"` });
  }

  return json(200, {
    district: meta.Item.name,
    state: meta.Item.state,
    as_of: nowIst(),
    verdict: 'unknown',
    headline: 'No verdict yet',
    avalanche: null,
    roads: [],
    forecast: null,
    coverage: { complete: false, note: 'Verdict engine not connected yet (build in progress).' },
    reports: [],
  });
}
