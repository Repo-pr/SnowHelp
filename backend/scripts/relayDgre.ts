/**
 * India relay for DGRE avalanche bulletins.
 *
 * Why: drdo.gov.in refuses connections from outside India (ECONNREFUSED from
 * AWS Sydney), and this AWS account is limited to ap-southeast-2. So this
 * script runs on a computer in India: it downloads the official PDF, parses
 * it with the same code the Lambda uses, and writes the result to DynamoDB.
 * The data is unchanged official DGRE data, with its bulletin ID and PDF link.
 *
 * Run once a day after 17:00 IST (when the new bulletin is out):
 *   npm run relay:dgre
 * Needs: `aws login` done on this computer (region ap-southeast-2).
 */
process.env.TABLE_NAME ??= 'snowhelp-DistrictStatus';

const { ingestAvalanche } = await import('../src/handlers/ingest');
const log = await ingestAvalanche();
for (const line of log) console.log(line);
