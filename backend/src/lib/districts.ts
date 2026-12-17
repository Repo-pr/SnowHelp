import type { District } from '../sources/types';
import data from '../../../data/districts.json';

export const DISTRICTS: District[] = data.districts;

export function findDistrict(slug: string): District | undefined {
  return DISTRICTS.find((d) => d.slug === slug);
}
