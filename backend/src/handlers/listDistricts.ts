import type { APIGatewayProxyResultV2 } from 'aws-lambda';
import { DISTRICTS } from '../lib/districts';
import { json } from '../lib/http';

/** GET /api/districts: the districts SnowHelp covers. See docs/API.md */
export async function handler(): Promise<APIGatewayProxyResultV2> {
  return json(
    200,
    {
      districts: DISTRICTS.map((d) => ({ slug: d.slug, name: d.name, state: d.state })),
    },
    300,
  );
}
