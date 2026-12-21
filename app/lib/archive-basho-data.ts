import { CURRENT_BASHO_ID } from './current-basho';
import { torikumiArchive, type TorikumiDataSet } from './torikumi-data';
import { juryo, makuuchiData, type RankGroup } from './sumo-data';
import {
  MARCH2026_BASHO_NAME,
  MARCH2026_JURYO_DATA,
  MARCH2026_MAKUUCHI_DATA,
  MARCH2026_UPDATED_AT,
  MARCH2026_YEAR,
} from './march2026-banzuke-data';
import { MARCH2026_TORIKUMI_DATA } from './march2026-torikumi-data';
import {
  MAY2026_BASHO_NAME,
  MAY2026_JURYO_DATA,
  MAY2026_MAKUUCHI_DATA,
  MAY2026_UPDATED_AT,
  MAY2026_YEAR,
} from './may2026-banzuke-data';
import { MAY2026_TORIKUMI_DATA } from './may2026-data';
import {
  JULY2026_BASHO_NAME,
  JULY2026_JURYO_DATA,
  JULY2026_MAKUUCHI_DATA,
  JULY2026_UPDATED_AT,
  JULY2026_YEAR,
} from './july2026-banzuke-data';
import { JULY2026_TORIKUMI_DATA } from './july2026-data';
import {
  NOVEMBER2026_BASHO_NAME,
  NOVEMBER2026_JURYO_DATA,
  NOVEMBER2026_MAKUUCHI_DATA,
  NOVEMBER2026_UPDATED_AT,
  NOVEMBER2026_YEAR,
} from './november2026-banzuke-data';
import { NOVEMBER2026_TORIKUMI_DATA } from './november2026-data';
import {
  SEPTEMBER2026_BASHO_NAME,
  SEPTEMBER2026_JURYO_DATA,
  SEPTEMBER2026_MAKUUCHI_DATA,
  SEPTEMBER2026_UPDATED_AT,
  SEPTEMBER2026_YEAR,
} from './september2026-banzuke-data';
import { SEPTEMBER2026_TORIKUMI_DATA } from './september2026-data';

export interface ArchiveBanzukeData {
  bashoName: string;
  year: string;
  updatedAt: string;
  makuuchi: RankGroup[];
  juryo: RankGroup[];
}

const CURRENT_BANZUKE_DATA: ArchiveBanzukeData = {
  bashoName: torikumiArchive.bashoName,
  year: torikumiArchive.year,
  updatedAt: torikumiArchive.resultUpdatedAt,
  makuuchi: makuuchiData,
  juryo,
};

const MARCH2026_BANZUKE_DATA: ArchiveBanzukeData = {
  bashoName: MARCH2026_BASHO_NAME,
  year: MARCH2026_YEAR,
  updatedAt: MARCH2026_UPDATED_AT,
  makuuchi: MARCH2026_MAKUUCHI_DATA,
  juryo: MARCH2026_JURYO_DATA,
};

const MAY2026_BANZUKE_DATA: ArchiveBanzukeData = {
  bashoName: MAY2026_BASHO_NAME,
  year: MAY2026_YEAR,
  updatedAt: MAY2026_UPDATED_AT,
  makuuchi: MAY2026_MAKUUCHI_DATA,
  juryo: MAY2026_JURYO_DATA,
};

const JULY2026_BANZUKE_DATA: ArchiveBanzukeData = {
  bashoName: JULY2026_BASHO_NAME,
  year: JULY2026_YEAR,
  updatedAt: JULY2026_UPDATED_AT,
  makuuchi: JULY2026_MAKUUCHI_DATA,
  juryo: JULY2026_JURYO_DATA,
};

const NOVEMBER2026_BANZUKE_DATA: ArchiveBanzukeData = {
  bashoName: NOVEMBER2026_BASHO_NAME,
  year: NOVEMBER2026_YEAR,
  updatedAt: NOVEMBER2026_UPDATED_AT,
  makuuchi: NOVEMBER2026_MAKUUCHI_DATA,
  juryo: NOVEMBER2026_JURYO_DATA,
};

const SEPTEMBER2026_BANZUKE_DATA: ArchiveBanzukeData = {
  bashoName: SEPTEMBER2026_BASHO_NAME,
  year: SEPTEMBER2026_YEAR,
  updatedAt: SEPTEMBER2026_UPDATED_AT,
  makuuchi: SEPTEMBER2026_MAKUUCHI_DATA,
  juryo: SEPTEMBER2026_JURYO_DATA,
};

export { CURRENT_BANZUKE_PATH, CURRENT_BASHO_ID, CURRENT_RESULT_PATH, CURRENT_SCHEDULE_PATH } from './current-basho';

export function getTorikumiArchiveByMonthKey(monthKey: string): TorikumiDataSet {
  if (monthKey === '202611') {
    return NOVEMBER2026_TORIKUMI_DATA;
  }
  if (monthKey === '202609') {
    return SEPTEMBER2026_TORIKUMI_DATA;
  }
  if (monthKey === '202607') {
    return JULY2026_TORIKUMI_DATA;
  }
  if (monthKey === '202603') {
    return MARCH2026_TORIKUMI_DATA;
  }
  if (monthKey === '202605') {
    return MAY2026_TORIKUMI_DATA;
  }
  if (monthKey === CURRENT_BASHO_ID) {
    return torikumiArchive;
  }
  throw new Error(`Unknown basho month key: ${monthKey}`);
}

export function getBanzukeDataByMonthKey(monthKey: string): ArchiveBanzukeData {
  if (monthKey === '202611') {
    return NOVEMBER2026_BANZUKE_DATA;
  }
  if (monthKey === '202609') {
    return SEPTEMBER2026_BANZUKE_DATA;
  }
  if (monthKey === '202607') {
    return JULY2026_BANZUKE_DATA;
  }
  if (monthKey === '202603') {
    return MARCH2026_BANZUKE_DATA;
  }
  if (monthKey === '202605') {
    return MAY2026_BANZUKE_DATA;
  }
  if (monthKey === CURRENT_BASHO_ID) {
    return CURRENT_BANZUKE_DATA;
  }
  throw new Error(`Unknown basho month key: ${monthKey}`);
}
