import { useEffect, useState } from 'react';
import { API_URL } from '../api';

/** What GET /api/aws returns (see docs/API.md) */
export interface AwsInfo {
  service: string;
  region: string | null;
  request: { lambda_request_id: string; api_request_id: string; received_at: string };
  lambda: {
    function_name: string; version: string; runtime: string | null; architecture: string;
    memory_mb: number; cold_start: boolean; instance_started_at: string; log_group: string;
  };
  dynamodb:
    | { ok: true; table: string; read: string; read_ms: number; item_found: boolean; forecast_fetched_at: string | null }
    | { ok: false; table: string; error: string };
  schedules: { job: string; every: string; by: string }[];
}

type Load =
  | { state: 'loading' }
  | { state: 'ready'; info: AwsInfo; roundTripMs: number; at: string }
  | { state: 'error'; message: string };

const REGION_NAMES: Record<string, string> = { 'ap-southeast-2': 'Asia Pacific (Sydney)' };

const SERVICES: [string, string][] = [
  ['AWS Amplify Hosting', 'Serves this app (a PWA) over HTTPS'],
  ['Amazon API Gateway (HTTP API)', 'The /api/* endpoints, with CORS and a request rate cap'],
  ['AWS Lambda (Node.js 22, arm64)', '13 functions: verdicts, departure window, drive time, trips, SOS, reports, alerts, read aloud, ingest'],
  ['Amazon DynamoDB', '4 tables: district status, trips, SOS messages, reports and alerts'],
  ['Amazon EventBridge rules', 'Ingest every hour, trip checks every 5 min, route alerts every 15 min'],
  ['Amazon SNS', 'Emails trip alerts, SOS messages and route alerts to contacts'],
  ['Amazon Location Service', 'Map tiles with India’s official borders, Places search for the nearest hospitals, police and fuel and for your starting town, and Routes for the drive time and live traffic incidents (road closures) on each district’s main road'],
  ['Amazon Polly', 'Reads the verdict and survival steps aloud in Hindi and English'],
  ['Amazon CloudWatch Logs', 'One log group per function, kept 14 days'],
  ['AWS SAM / CloudFormation', 'The whole backend is one template, deployed with one command'],
  ['AWS IAM', 'Each function may only make the calls it needs'],
];

function fmt(iso: string | null | undefined) {
  if (!iso) return 'not known';
  return new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', second: '2-digit' }) + ' IST';
}

/** "How this runs on AWS": live proof from the API, plus what each service does */
export function AwsPage({ onClose }: { onClose: () => void }) {
  const [load, setLoad] = useState<Load>({ state: 'loading' });

  const run = async () => {
    setLoad({ state: 'loading' });
    if (!API_URL) return setLoad({ state: 'error', message: 'App is not configured: VITE_API_URL is missing.' });
    if (!navigator.onLine) return setLoad({ state: 'error', message: 'No internet right now. This page needs the network, because it asks AWS live.' });
    const t0 = performance.now();
    try {
      const res = await fetch(`${API_URL}/api/aws`, { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
      if (!res.ok) throw new Error(`The API answered ${res.status}. If the backend was just updated, it may need deploying.`);
      const info = (await res.json()) as AwsInfo;
      setLoad({ state: 'ready', info, roundTripMs: Math.round(performance.now() - t0), at: new Date().toISOString() });
    } catch (e) {
      const err = e as Error;
      setLoad({ state: 'error', message: err.name === 'TimeoutError' ? 'The API did not answer within 10 seconds. Try again.' : err.message || 'Could not reach the API.' });
    }
  };
  // Opened from the footer link: start at the top of the page, not where the footer was
  useEffect(() => { window.scrollTo(0, 0); void run(); }, []);

  return (
    <section className="card aws-page">
      <div className="section">
        <button className="btn btn-ghost" onClick={onClose}>Back</button>
        <h2>How this runs on AWS</h2>
        <p className="small">This check asks the SnowHelp API right now. The answer below comes from a Lambda function that just ran in AWS and read DynamoDB.</p>
      </div>

      <div className="section">
        <h2>Live check</h2>
        {load.state === 'loading' && <p className="muted">Asking AWS…</p>}
        {load.state === 'error' && (
          <div role="alert">
            <p className="error-text">{load.message}</p>
            <button className="btn" onClick={run}>Try again</button>
          </div>
        )}
        {load.state === 'ready' && <LiveProof {...load} onRun={run} />}
      </div>

      <div className="section">
        <h2>What each AWS service does here</h2>
        <ul className="aws-services">
          {SERVICES.map(([name, what]) => <li key={name}><strong>{name}:</strong> {what}</li>)}
        </ul>
        <p className="source">
          Full detail with the feature each one powers: <a href="https://github.com/Repo-pr/SnowHelp/blob/main/docs/AWS_USAGE.md" target="_blank" rel="noreferrer">docs/AWS_USAGE.md</a>. Diagram: <a href="https://github.com/Repo-pr/SnowHelp/blob/main/docs/ARCHITECTURE.md" target="_blank" rel="noreferrer">docs/ARCHITECTURE.md</a>.
        </p>
        <p className="aws-note">No generative AI in the verdict: it follows fixed rules from official data, because a guessed ‘road open’ could cost a life.</p>
      </div>
    </section>
  );
}

export function LiveProof({ info, roundTripMs, at, onRun }: { info: AwsInfo; roundTripMs: number; at: string; onRun: () => void }) {
  const d = info.dynamodb;
  return (
    <>
      <dl className="aws-kv">
        <dt>Region</dt><dd>{info.region}{info.region && REGION_NAMES[info.region] ? ` (${REGION_NAMES[info.region]})` : ''}
          {info.region === 'ap-southeast-2' && <span className="small muted" style={{ display: 'block' }}>Why Sydney: the AWS account this was built on only allows Sydney. Mumbai (ap-south-1) would be closer to Himalayan users and cut each request’s round trip; the stack is one SAM template, so moving it is a redeploy. The app saves data on the phone, so it still works when the connection is slow.</span>}</dd>
        <dt>Lambda request id</dt><dd className="mono">{info.request.lambda_request_id}</dd>
        <dt>API Gateway request id</dt><dd className="mono">{info.request.api_request_id}</dd>
        <dt>Function</dt><dd className="mono">{info.lambda.function_name}</dd>
        <dt>Runtime</dt><dd>{info.lambda.runtime ?? 'not known'}, {info.lambda.architecture === 'arm64' ? 'arm64 (Graviton)' : info.lambda.architecture}, {info.lambda.memory_mb} MB</dd>
        <dt>Cold start</dt><dd>{info.lambda.cold_start ? 'Yes, a new instance started for this request' : `No, instance running since ${fmt(info.lambda.instance_started_at)}`}</dd>
        <dt>DynamoDB</dt>
        <dd>
          {d.ok
            ? <>Read <span className="mono">{d.table}</span> in {d.read_ms} ms. {d.item_found ? <>Latest forecast saved by the hourly ingest job at {fmt(d.forecast_fetched_at)}.</> : 'No forecast saved yet: run the ingest job.'}</>
            : <span className="error-text">{d.error}</span>}
        </dd>
        <dt>Round trip from this phone</dt><dd>{roundTripMs} ms</dd>
        <dt>Checked at</dt><dd>{fmt(at)}</dd>
      </dl>
      <p className="small"><strong>Scheduled jobs:</strong> {info.schedules.map((s) => `${s.job} (every ${s.every})`).join('; ')}.</p>
      <p className="source">Search CloudWatch Logs group <span className="mono">{info.lambda.log_group}</span> for the Lambda request id above to see this exact request.</p>
      <button className="btn" onClick={onRun}>Run the check again</button>
    </>
  );
}
