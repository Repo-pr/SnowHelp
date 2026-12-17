import type { RoadReport, RoadReportSource, RoadStatus } from './types';
import demo from '../../../data/demo-roads.json';

/**
 * District daily road status: manual-entry (demo data) adapter.
 *
 * What we found (17 Dec 2026): there is no machine-readable official feed of
 * district road status for HP, Uttarakhand, J&K or Ladakh. Closures are
 * published as State Emergency Operation Centre press notes / PDFs, district
 * administration social-media posts and news reports, in changing formats.
 * Parsing those reliably in 4 days is not realistic.
 *
 * So this adapter loads /data/demo-roads.json, which is hand-entered and
 * labelled demo data everywhere it appears. To use a real source later,
 * write another class implementing RoadReportSource (e.g. an SEOC PDF parser)
 * and register it in the ingest handler. Nothing in the API has to change.
 */

const STATUSES: RoadStatus[] = ['open', 'caution', 'closed'];

export class DemoRoadReportSource implements RoadReportSource {
  readonly name = 'demo road scenarios (data/demo-roads.json)';

  async fetchReports(_date: string): Promise<RoadReport[]> {
    return demo.reports.map((r) => ({
      district: r.district,
      date: 'demo',
      as_of: demo.entered_at,
      source: demo.source,
      demo_data: true,
      roads: r.roads.map((road) => {
        if (!STATUSES.includes(road.status as RoadStatus)) {
          throw new Error(`demo-roads.json: bad status "${road.status}" for ${road.name}`);
        }
        return {
          name: road.name,
          status: road.status as RoadStatus,
          reason: road.reason ?? null,
          source: demo.source,
          as_of: demo.entered_at,
          demo_data: true,
        };
      }),
    }));
  }
}
