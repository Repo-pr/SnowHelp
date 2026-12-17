import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../api', () => ({ API_URL: 'https://api.example.com' }));
import { AwsPage, LiveProof, type AwsInfo } from './AwsPage';

const INFO: AwsInfo = {
  service: 'SnowHelp API', region: 'ap-southeast-2',
  request: { lambda_request_id: 'lambda-req-1', api_request_id: 'api-req-1', received_at: '2026-12-17T18:00:00Z' },
  lambda: { function_name: 'snowhelp-AwsInfoFunction-x', version: '$LATEST', runtime: 'AWS_Lambda_nodejs22.x', architecture: 'arm64', memory_mb: 256, cold_start: true, instance_started_at: '2026-12-17T18:00:00Z', log_group: '/aws/lambda/snowhelp-awsInfo' },
  dynamodb: { ok: true, table: 'snowhelp-DistrictStatus', read: 'GetItem', read_ms: 12, item_found: true, forecast_fetched_at: '2026-12-17T17:30:00Z' },
  schedules: [{ job: 'Ingest', every: '1 hour', by: 'EventBridge' }],
};

describe('How this runs on AWS', () => {
  it('shows a loading state first, and lists the services', () => {
    const html = renderToString(<AwsPage onClose={() => {}} />);
    expect(html).toContain('Asking AWS');
    expect(html).toContain('Amazon DynamoDB');
  });
  it('shows the live proof from the API', () => {
    const html = renderToString(<LiveProof info={INFO} roundTripMs={240} at="2026-12-17T18:00:01Z" onRun={() => {}} />);
    expect(html).toContain('lambda-req-1');
    expect(html).toContain('Asia Pacific (Sydney)');
    expect(html).toContain('arm64 (Graviton)');
    expect(html).toContain('/aws/lambda/snowhelp-awsInfo');
  });
  it('says when DynamoDB could not be read', () => {
    const html = renderToString(<LiveProof info={{ ...INFO, dynamodb: { ok: false, table: 't', error: 'Could not read DynamoDB just now.' } }} roundTripMs={1} at="2026-12-17T18:00:01Z" onRun={() => {}} />);
    expect(html).toContain('Could not read DynamoDB just now.');
  });
});
