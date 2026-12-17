import { beforeEach, describe, expect, it, vi } from 'vitest';

const send = vi.fn();
vi.mock('@aws-sdk/lib-dynamodb', async (orig) => {
  const real = await orig<typeof import('@aws-sdk/lib-dynamodb')>();
  return { ...real, DynamoDBDocumentClient: { from: () => ({ send }) } };
});

const event = { requestContext: { requestId: 'api-req-1' } } as never;
const context = {
  awsRequestId: 'lambda-req-1', functionName: 'snowhelp-AwsInfoFunction-x', functionVersion: '$LATEST',
  memoryLimitInMB: '256', logGroupName: '/aws/lambda/snowhelp-awsInfo',
} as never;

describe('GET /api/aws', () => {
  beforeEach(() => {
    send.mockReset();
    process.env.TABLE_NAME = 'snowhelp-DistrictStatus';
    process.env.AWS_REGION = 'ap-southeast-2';
  });

  it('reports the region, the request ids and a real DynamoDB read, and no account id', async () => {
    send.mockResolvedValue({ Item: { data: { fetched_at: '2026-12-17T23:00:00+05:30' } } });
    const { handler } = await import('../src/handlers/awsInfo');
    const res = (await handler(event, context)) as { statusCode: number; body: string };
    const body = JSON.parse(res.body);
    expect(res.statusCode).toBe(200);
    expect(body.region).toBe('ap-southeast-2');
    expect(body.request).toMatchObject({ lambda_request_id: 'lambda-req-1', api_request_id: 'api-req-1' });
    expect(body.dynamodb).toMatchObject({ ok: true, item_found: true, forecast_fetched_at: '2026-12-17T23:00:00+05:30' });
    expect(body.lambda.cold_start).toBe(true);
    expect(res.body).not.toMatch(/arn:aws|\d{12}/);
  });

  it('still answers when DynamoDB fails, and says so', async () => {
    send.mockRejectedValue(new Error('boom'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { handler } = await import('../src/handlers/awsInfo');
    const body = JSON.parse(((await handler(event, context)) as { body: string }).body);
    expect(body.dynamodb).toMatchObject({ ok: false });
    expect(body.lambda.cold_start).toBe(false);
  });
});

describe('network limits', () => {
  it('allow the call when the counter cannot be reached', async () => {
    vi.resetModules();
    vi.doMock('../src/lib/communityStore', () => ({ takeToken: vi.fn().mockRejectedValue(new Error('down')) }));
    process.env.COMMUNITY_TABLE = 'snowhelp-Community';
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { withinLimit } = await import('../src/lib/limits');
    expect(await withinLimit('trip', '1.2.3.4', 20)).toBe(true);
  });
  it('block the call when the counter says the limit is used up', async () => {
    vi.resetModules();
    vi.doMock('../src/lib/communityStore', () => ({ takeToken: vi.fn().mockResolvedValue(false) }));
    process.env.COMMUNITY_TABLE = 'snowhelp-Community';
    const { withinLimit } = await import('../src/lib/limits');
    expect(await withinLimit('trip', '1.2.3.4', 20)).toBe(false);
  });
});
