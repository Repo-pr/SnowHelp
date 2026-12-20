/**
 * India relay for DGRE avalanche bulletins.
 *
 * Why: drdo.gov.in refuses connections from outside India (ECONNREFUSED from
 * AWS Sydney), and this AWS account is limited to ap-southeast-2. So this
 * script runs on a computer in India: it downloads the official PDF, parses
 * it with the same code the Lambda uses, and writes the result to DynamoDB.
 * The data is unchanged official DGRE data, with its bulletin ID and PDF link.
 *
 * Not needed once the Mumbai relay (relay/README.md) is set up. Manual backup,
 * run after 17:00 IST (when the new bulletin is out):
 *   npm run relay:dgre
 * Needs: `aws login` done on this computer (region ap-southeast-2).
 */
process.env.TABLE_NAME ??= 'snowhelp-DistrictStatus';

// Optional: the PDF link copied from DGRE's page, when today's file name doesn't match our patterns:
//   npm run relay:dgre -- https://drdo.gov.in/drdo/sites/default/files/avalanche_warning_bulletin/<file>.pdf
const url = process.argv.slice(2).find((a) => /^https:\/\/drdo\.gov\.in\/.+\.pdf$/i.test(a));
process.env.DGRE_VERBOSE = '1';

const { ingestAvalanche, saveBulletin } = await import('../src/handlers/ingest');
const { DgreBulletinSource } = await import('../src/sources/dgreBulletin');
if (url) {
  const b = await new DgreBulletinSource().fetchBulletin('', [url]);
  if (!b) {
    console.log(`Could not read a bulletin from ${url}`);
  } else {
    const date = b.issued_at.slice(0, 10);
    for (const line of await saveBulletin(date, b)) console.log(line);
  }
} else {
  const log = await ingestAvalanche();
  for (const line of log) console.log(line);
}
