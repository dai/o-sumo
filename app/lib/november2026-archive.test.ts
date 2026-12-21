import { describe, expect, it } from 'vitest';
import {
  getBanzukeDataByMonthKey,
  getTorikumiArchiveByMonthKey,
} from './archive-basho-data';
import { PAST_BASHO } from './archives-data';
import {
  NOVEMBER2026_BASHO_NAME,
  NOVEMBER2026_JURYO_DATA,
  NOVEMBER2026_MAKUUCHI_DATA,
  NOVEMBER2026_UPDATED_AT,
  NOVEMBER2026_YEAR,
} from './november2026-banzuke-data';
import { NOVEMBER2026_TORIKUMI_DATA } from './november2026-data';
import { resolvePageMeta } from './page-meta';
import { getSitemapEntries } from './sitemap';
import { getAllArchiveRouteConfigs } from './torikumi-routes';

describe('November 2026 archive', () => {
  it('keeps the finalized November snapshot contract independent from the current data module', () => {
    const resultDays = NOVEMBER2026_TORIKUMI_DATA.resultDays ?? [];
    const scheduleDays = NOVEMBER2026_TORIKUMI_DATA.scheduleDays ?? [];
    const countRikishi = (groups: Array<{ east: unknown[]; west: unknown[] }>) => groups
      .reduce((count, group) => count + group.east.length + group.west.length, 0);

    expect(NOVEMBER2026_TORIKUMI_DATA).toMatchObject({
      bashoId: 638,
      bashoName: NOVEMBER2026_BASHO_NAME,
      year: NOVEMBER2026_YEAR,
      resultUpdatedAt: NOVEMBER2026_UPDATED_AT,
    });
    expect(resultDays).toHaveLength(15);
    expect(scheduleDays).toHaveLength(15);
    expect(resultDays.map((day) => day.pathDate)).toEqual([
      '20261108', '20261109', '20261110', '20261111', '20261112',
      '20261113', '20261114', '20261115', '20261116', '20261117',
      '20261118', '20261119', '20261120', '20261121', '20261122',
    ]);
    expect(scheduleDays.map((day) => day.pathDate)).toEqual(resultDays.map((day) => day.pathDate));
    expect([...resultDays, ...scheduleDays].every((day) => day.status === 'published')).toBe(true);
    expect(countRikishi(NOVEMBER2026_MAKUUCHI_DATA)).toBe(42);
    expect(countRikishi(NOVEMBER2026_JURYO_DATA)).toBe(28);
  });

  it('resolves November explicitly from its archive snapshots', () => {
    expect(getTorikumiArchiveByMonthKey('202611')).toBe(NOVEMBER2026_TORIKUMI_DATA);
    expect(getBanzukeDataByMonthKey('202611')).toMatchObject({
      bashoName: NOVEMBER2026_BASHO_NAME,
      year: NOVEMBER2026_YEAR,
      updatedAt: NOVEMBER2026_UPDATED_AT,
      makuuchi: NOVEMBER2026_MAKUUCHI_DATA,
      juryo: NOVEMBER2026_JURYO_DATA,
    });
  });

  it('lists November, September, July, May, and March as newest-first archives', () => {
    expect(PAST_BASHO.map((basho) => basho.id)).toEqual(['202611', '202609', '202607', '202605', '202603']);
  });

  it('keeps routes, metadata, and sitemap URLs unique across all basho', () => {
    const routeConfigs = getAllArchiveRouteConfigs();
    const monthKeys = routeConfigs.map((config) => config.monthKey);
    const routePaths = routeConfigs.flatMap((config) => [config.banzukePath, config.resultPath, config.schedulePath]);
    const sitemapPaths = getSitemapEntries(routeConfigs).map((entry) => entry.loc);

    expect(new Set(monthKeys).size).toBe(monthKeys.length);
    expect(new Set(routePaths).size).toBe(routePaths.length);
    expect(sitemapPaths.filter((path) => path === '/202611-banzuke/')).toHaveLength(1);
    expect(sitemapPaths.filter((path) => path === '/202611-torikumi/')).toHaveLength(1);
    expect(sitemapPaths.filter((path) => path === '/202611-yotei/')).toHaveLength(1);
    expect(resolvePageMeta('/202611-torikumi/')).toMatchObject({
      title: '2026年11月場所 取組・星取表 | o-sumo',
      canonicalUrl: 'https://osada.us/202611-torikumi/',
    });
  });
});
