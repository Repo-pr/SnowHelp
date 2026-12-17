import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2, Context } from 'aws-lambda';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand } from '@aws-sdk/lib-dynamodb';
import { json } from '../lib/http';

/**
 * GET /api/aws: live proof of where and how this request ran, for the app's
 * "How this runs on AWS" page and the demo video. See docs/API.md.
 *
 * It does one real DynamoDB read (the latest forecast for one district) and
 * reports how long it took. It shows no account id, no ARN and nothing about
 * the caller. The Lambda request id can be searched for in CloudWatch Logs.
 */
const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const PROBE_DISTRICT = 'lahaul-spiti';
const startedAt = new Date().toISOString();
let coldStart = true;

export async function handler(event: APIGatewayProxyEventV2, context: Context): Promise<APIGatewayProxyResultV2> {
  const wasCold = coldStart;
  coldStart = false;

  const table = process.env.TABLE_NAME ?? '';
  let dynamodb: Record<string, unknown>;
  const t0 = Date.now();
  try {
    const r = await db.send(new GetCommand({ TableName: table, Key: { district: PROBE_DISTRICT, record: 'forecast#latest' } }));
    const fetchedAt = (r.Item?.data as { fetched_at?: string } | undefined)?.fetched_at ?? null;
    dynamodb = {
      ok: true,
      table,
      read: `GetItem ${PROBE_DISTRICT} / forecast#latest`,
      read_ms: Date.now() - t0,
      item_found: Boolean(r.Item),
      forecast_fetched_at: fetchedAt, // written by the hourly ingest Lambda
    };
  } catch (e) {
    console.error(e);
    dynamodb = { ok: false, table, error: 'Could not read DynamoDB just now.' };
  }

  const request = {
    lambda_request_id: context.awsRequestId,
    api_request_id: event.requestContext.requestId,
    received_at: new Date().toISOString(),
  };
  // One line to find in CloudWatch Logs, with the same ids the app shows
  console.log(JSON.stringify({ msg: 'aws-info', ...request }));

  return json(200, {
    service: 'SnowHelp API',
    region: process.env.AWS_REGION ?? null,
    request,
    lambda: {
      function_name: context.functionName,
      version: context.functionVersion,
      runtime: process.env.AWS_EXECUTION_ENV ?? null,
      architecture: process.arch, // arm64 = Graviton
      memory_mb: Number(context.memoryLimitInMB),
      cold_start: wasCold,
      instance_started_at: startedAt,
      log_group: context.logGroupName,
    },
    dynamodb,
    schedules: [
      { job: 'Ingest avalanche alerts and weather', every: '1 hour', by: 'EventBridge' },
      { job: "Check trips for missed check-ins (dead man's switch)", every: '5 minutes', by: 'EventBridge' },
      { job: 'Check route alerts for verdict changes', every: '15 minutes', by: 'EventBridge' },
    ],
  });
}
