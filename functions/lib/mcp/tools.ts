import {
  CURRENT_BANZUKE_PATH,
  CURRENT_BASHO_ID,
  CURRENT_RESULT_PATH,
  CURRENT_SCHEDULE_PATH,
} from '../../../app/lib/current-basho';
import { PAST_BASHO } from '../../../app/lib/archives-data';
import { archiveJsonPath, isArchiveDocument } from '../../../app/lib/archive-types';
import { matchesSearch, normalizeSearchText } from '../../../app/lib/search';
import type { TorikumiDataSet } from '../../../app/lib/torikumi-data';

export interface RikishiSearchItem {
  id: number;
  name: string;
  yomi: string;
  currentRank: string;
  profileUrl: string;
  apiUrl: string;
}

export type OfficialKind = 'gyoji' | 'yobidashi';
export type OfficialFilter = OfficialKind | 'all';

export interface OfficialSearchItem {
  id: number;
  kind: OfficialKind;
  name: string;
  yomi: string;
  realName: string;
  rank: string;
  rankCode: string;
  affiliation: string;
  nameHistory?: string[];
  profileUrl: string;
  apiUrl: string;
}

export interface OfficialSearchResult {
  count: number;
  total: number;
  truncated: boolean;
  matches: OfficialSearchItem[];
  partial?: boolean;
  failedKinds?: OfficialKind[];
  warnings?: string[];
  error?: string;
}

export const MAX_OFFICIAL_SEARCH_RESULTS = 50;

interface RawOfficialIndexItem {
  id: number;
  name: string;
  yomi: string;
  realName: string;
  rank: string;
  rankCode: string;
  affiliation: string;
}

interface OfficialNameHistoryIndexPayload {
  gyoji?: Record<string, string[]>;
  yobidashi?: Record<string, string[]>;
}

interface TorikumiDayMatch {
  pathDate: string;
  status: string;
  dayHead?: string;
  data?: {
    makuuchi?: { matches?: unknown[] };
    juryo?: { matches?: unknown[] };
  };
}

interface TorikumiDataSetSummary {
  resultDays?: TorikumiDayMatch[];
  scheduleDays?: TorikumiDayMatch[];
}

/** Divisions that `get_banzuke` and `get_torikumi` can be narrowed to. */
export type DivisionFilter = 'makuuchi' | 'juryo' | 'all';

const DIVISION_KEYS = ['makuuchi', 'juryo'] as const;

export interface BanzukeOptions {
  division?: DivisionFilter;
  includeResults?: boolean;
}

export interface TorikumiOptions {
  division?: DivisionFilter;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Returns a copy of `document` that keeps only the requested division key. */
function pickDivision(document: Record<string, unknown>, division: DivisionFilter): Record<string, unknown> {
  const projected: Record<string, unknown> = { ...document };
  for (const key of DIVISION_KEYS) {
    if (key !== division) delete projected[key];
  }
  return projected;
}

/** Returns a copy of `document` whose rikishi entries drop the day-by-day `results` arrays. */
function stripDailyResults(document: Record<string, unknown>): Record<string, unknown> {
  const stripped: Record<string, unknown> = { ...document };
  for (const key of DIVISION_KEYS) {
    const groups = document[key];
    if (!Array.isArray(groups)) continue;
    stripped[key] = groups.map((group) => {
      if (!isRecord(group)) return group;
      const projectedGroup: Record<string, unknown> = { ...group };
      for (const side of ['east', 'west'] as const) {
        const entries = group[side];
        if (!Array.isArray(entries)) continue;
        projectedGroup[side] = entries.map((entry) => {
          if (!isRecord(entry)) return entry;
          const projectedEntry: Record<string, unknown> = { ...entry };
          delete projectedEntry.results;
          return projectedEntry;
        });
      }
      return projectedGroup;
    });
  }
  return stripped;
}

/**
 * Applies the optional response-size controls to a banzuke document.
 *
 * The defaults (`division: 'all'`, `includeResults: true`) return the document
 * unchanged, so existing callers keep the previous payload.
 */
export function projectBanzuke(document: unknown, options: BanzukeOptions = {}): unknown {
  if (!isRecord(document)) return document;
  const division = options.division ?? 'all';
  const includeResults = options.includeResults ?? true;
  let projected = document;
  if (!includeResults) projected = stripDailyResults(projected);
  if (division !== 'all') projected = pickDivision(projected, division);
  return projected;
}

/**
 * Applies the optional division filter to a single torikumi day.
 * `division: 'all'` returns the day unchanged.
 */
export function projectTorikumiDay(day: unknown, options: TorikumiOptions = {}): unknown {
  const division = options.division ?? 'all';
  if (division === 'all' || !isRecord(day)) return day;
  const data = day.data;
  if (!isRecord(data)) return day;
  return { ...day, data: pickDivision(data, division) };
}

export async function searchRikishi(
  query: string,
  fetcher: (path: string) => Promise<unknown | null>,
): Promise<{ count: number; matches: RikishiSearchItem[]; error?: string }> {
  const index = (await fetcher('/api/v1/rikishi.json')) as {
    rikishi?: Array<{ id: number; name: string; yomi: string; currentRank: string }>;
  } | null;
  if (!index || !Array.isArray(index.rikishi)) {
    return { count: 0, matches: [], error: 'Failed to load rikishi index.' };
  }
  const q = query.trim().toLowerCase();
  const matches = index.rikishi
    .filter((r) => r.name.toLowerCase().includes(q) || r.yomi.toLowerCase().includes(q))
    .slice(0, 20)
    .map((r) => ({
      id: r.id,
      name: r.name,
      yomi: r.yomi,
      currentRank: r.currentRank,
      profileUrl: `https://osada.us/rikishi/${r.id}/`,
      apiUrl: `https://osada.us/api/v1/rikishi/${r.id}.json`,
    }));
  return { count: matches.length, matches };
}

export async function getRikishiProfile(
  id: number,
  fetcher: (path: string) => Promise<unknown | null>,
): Promise<unknown> {
  const profile = await fetcher(`/api/v1/rikishi/${id}.json`);
  if (!profile) {
    return { error: `Rikishi with ID ${id} not found.` };
  }
  return profile;
}

async function fetchOfficialNameHistoryIndex(
  fetcher: (path: string) => Promise<unknown | null>,
): Promise<OfficialNameHistoryIndexPayload | null> {
  const payload = await fetcher('/api/v1/officials-name-history.json');
  if (!isRecord(payload)) return null;
  return payload as OfficialNameHistoryIndexPayload;
}

export async function searchOfficials(
  query: string | undefined,
  kind: OfficialFilter,
  fetcher: (path: string) => Promise<unknown | null>,
): Promise<OfficialSearchResult> {
  const kinds: OfficialKind[] = kind === 'all' ? ['gyoji', 'yobidashi'] : [kind];
  const nameHistoryPromise = fetchOfficialNameHistoryIndex(fetcher);
  const indexPromises = kinds.map((k) =>
    fetcher(`/api/v1/${k}.json`) as Promise<{ officials?: RawOfficialIndexItem[] } | null>,
  );
  const [nameHistoryIndex, ...rawIndexes] = await Promise.all([nameHistoryPromise, ...indexPromises]);

  const failedKinds: OfficialKind[] = [];
  const combined: OfficialSearchItem[] = [];

  for (let i = 0; i < kinds.length; i++) {
    const k = kinds[i];
    const index = rawIndexes[i];
    if (!index || !Array.isArray(index.officials)) {
      failedKinds.push(k);
      continue;
    }
    const historyMap = nameHistoryIndex?.[k];
    for (const official of index.officials) {
      const history = historyMap?.[String(official.id)];
      const validHistory = Array.isArray(history)
        ? history.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        : [];
      const item: OfficialSearchItem = {
        id: official.id,
        kind: k,
        name: official.name,
        yomi: official.yomi,
        realName: official.realName,
        rank: official.rank,
        rankCode: official.rankCode,
        affiliation: official.affiliation,
        profileUrl: `https://osada.us/${k}/${official.id}/`,
        apiUrl: `https://osada.us/api/v1/${k}/${official.id}.json`,
      };
      if (validHistory.length > 0) {
        item.nameHistory = validHistory;
      }
      combined.push(item);
    }
  }

  if (failedKinds.length === kinds.length) {
    return {
      count: 0,
      total: 0,
      truncated: false,
      matches: [],
      partial: false,
      failedKinds,
      error: `Failed to load official directory (${failedKinds.join(', ')}).`,
    };
  }

  const trimmedQuery = query?.trim() ?? '';
  const isQueryProvided = trimmedQuery.length > 0;
  const normalizedQuery = normalizeSearchText(trimmedQuery);

  const filtered = isQueryProvided
    ? (normalizedQuery
        ? combined.filter((item) =>
            matchesSearch(
              trimmedQuery,
              item.name,
              item.yomi,
              item.realName,
              item.rank,
              item.affiliation,
              ...(item.nameHistory ?? []),
            ),
          )
        : [])
    : combined;

  const total = filtered.length;
  const matches = isQueryProvided ? filtered.slice(0, MAX_OFFICIAL_SEARCH_RESULTS) : filtered;
  const count = matches.length;
  const truncated = count < total;

  const result: OfficialSearchResult = {
    count,
    total,
    truncated,
    matches,
  };

  if (nameHistoryIndex === null) {
    result.warnings = ['Failed to load officials name history index; nameHistory was not searched.'];
  }

  if (failedKinds.length > 0) {
    result.partial = true;
    result.failedKinds = failedKinds;
    result.error = `Failed to load ${failedKinds.join(', ')} directory; returning partial results.`;
  }

  return result;
}

export async function getOfficialProfile(
  kind: OfficialKind,
  id: number,
  fetcher: (path: string) => Promise<unknown | null>,
): Promise<unknown> {
  const profile = await fetcher(`/api/v1/${kind}/${id}.json`);
  if (!profile) {
    const label = kind === 'gyoji' ? 'Gyoji' : 'Yobidashi';
    return { error: `${label} with ID ${id} not found.` };
  }
  if (isRecord(profile)) {
    return {
      ...profile,
      profileUrl: `https://osada.us/${kind}/${id}/`,
      apiUrl: `https://osada.us/api/v1/${kind}/${id}.json`,
    };
  }
  return profile;
}

export async function getBanzuke(
  monthKey: string | undefined,
  fetcher: (path: string) => Promise<unknown | null>,
  options: BanzukeOptions = {},
): Promise<unknown> {
  if (!monthKey || monthKey === CURRENT_BASHO_ID) {
    const data = await fetcher('/api/v1/banzuke.json');
    if (!data) return { error: 'Failed to load current banzuke data.' };
    return projectBanzuke(data, options);
  }
  const supportedIds = [CURRENT_BASHO_ID, ...PAST_BASHO.map((b) => b.id)];
  if (!supportedIds.includes(monthKey)) {
    return {
      error: `Unsupported monthKey: ${monthKey}. Supported basho: ${supportedIds.join(', ')}.`,
    };
  }
  const payload = await fetcher(archiveJsonPath(monthKey));
  if (!isArchiveDocument(payload, monthKey)) {
    return { error: `Failed to load banzuke data for ${monthKey}.` };
  }
  return projectBanzuke(payload.banzuke, options);
}

export async function getTorikumi(
  pathDate: string,
  mode: 'result' | 'schedule',
  fetcher: (path: string) => Promise<unknown | null>,
  options: TorikumiOptions = {},
): Promise<unknown> {
  const torikumi = (await fetcher('/api/v1/torikumi.json')) as TorikumiDataSetSummary | null;
  if (!torikumi) {
    return { error: 'Failed to load torikumi dataset.' };
  }
  const days = mode === 'schedule' ? torikumi.scheduleDays : torikumi.resultDays;
  const day = days?.find((d) => d.pathDate === pathDate);
  if (day) {
    return projectTorikumiDay(day, options);
  }
  const monthKey = pathDate.slice(0, 6);
  if (PAST_BASHO.some((b) => b.id === monthKey)) {
    const payload = await fetcher(archiveJsonPath(monthKey));
    if (isArchiveDocument(payload, monthKey)) {
      const archiveData = payload.torikumi as TorikumiDataSet;
      const aDays = mode === 'schedule' ? archiveData.scheduleDays : archiveData.resultDays;
      const aDay = aDays?.find((d) => d.pathDate === pathDate);
      if (aDay) return projectTorikumiDay(aDay, options);
    }
  }
  return { error: `No ${mode} data found for date ${pathDate}.` };
}

export function listBasho(): unknown {
  return {
    current: {
      id: CURRENT_BASHO_ID,
      banzukePath: CURRENT_BANZUKE_PATH,
      resultPath: CURRENT_RESULT_PATH,
      schedulePath: CURRENT_SCHEDULE_PATH,
      pageUrls: {
        banzuke: `https://osada.us${CURRENT_BANZUKE_PATH}/`,
        result: `https://osada.us${CURRENT_RESULT_PATH}/`,
        schedule: `https://osada.us${CURRENT_SCHEDULE_PATH}/`,
      },
      apiUrl: 'https://osada.us/api/v1/banzuke.json',
    },
    archive: PAST_BASHO.map((basho) => ({
      id: basho.id,
      year: basho.year,
      name: basho.name,
      banzukePath: basho.banzukePath,
      resultPath: basho.resultPath,
      schedulePath: basho.schedulePath,
      pageUrls: {
        banzuke: `https://osada.us${basho.banzukePath}/`,
        result: `https://osada.us${basho.resultPath}/`,
        schedule: `https://osada.us${basho.schedulePath}/`,
      },
    })),
  };
}
