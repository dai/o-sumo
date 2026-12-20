import type { ArchiveBanzukeDocument } from './archive-types';
import { getLoadedArchiveDocument } from './archive-client';
import { torikumiMonthKey } from './torikumi-data';
import { getDayPath } from './torikumi-routes';
import { juryo, makuuchiData, type RankGroup, type Rikishi } from './sumo-data';
import type { TorikumiArchiveDay } from './torikumi-data';
import { toRomaji } from './romaji';

function allRikishi(groups: RankGroup[]): Rikishi[] {
  return groups.flatMap((group) => [...group.east, ...group.west]);
}

const canonicalRikishi = [...allRikishi(makuuchiData), ...allRikishi(juryo)];
export const canonicalNameMap = new Map(canonicalRikishi.map((rikishi) => [rikishi.profileUrl, rikishi.name] as const));
export const canonicalYomiMap = new Map(canonicalRikishi.map((rikishi) => [rikishi.profileUrl, rikishi.yomi] as const));

export function divisionAnchorId(division: '幕内' | '十両', boutNo: number): string {
  return `bout-${division === '幕内' ? 'makuuchi' : 'juryo'}-${boutNo}`;
}

function getResultDaysByMonthKey(monthKey: string) {
  return getLoadedArchiveDocument(monthKey)?.torikumi.resultDays ?? [];
}

function isSettledResultDay(day: TorikumiArchiveDay): boolean {
  return [day.data.makuuchi, day.data.juryo].some((divisionDay) =>
    divisionDay.matches.some((match) => Boolean(match.winner)),
  );
}

export function buildResultLinkMap(monthKey: string = torikumiMonthKey): Map<string, string> {
  const map = new Map<string, string>();
  const resultDays = getResultDaysByMonthKey(monthKey).filter(isSettledResultDay);

  for (const day of resultDays) {
    for (const divisionDay of [day.data.makuuchi, day.data.juryo]) {
      for (const match of divisionDay.matches) {
        const href = `${getDayPath(day, 'result')}#${divisionAnchorId(divisionDay.division, match.boutNo)}`;
        map.set(`${match.eastProfileUrl}:${day.day}`, href);
        map.set(`${match.westProfileUrl}:${day.day}`, href);
      }
    }
  }
  return map;
}

export function displayShikona(rikishi: Rikishi, profileNameMap: Map<string, string>): string {
  return profileNameMap.get(rikishi.profileUrl) ?? rikishi.name;
}

export function canonicalShikona(profileUrl: string, fallbackName: string): string {
  return canonicalNameMap.get(profileUrl) ?? fallbackName;
}

export function canonicalEnglish(profileUrl: string, _fallbackName?: string, explicitEnglish?: string): string {
  if (explicitEnglish && explicitEnglish.trim().length > 0) {
    return explicitEnglish;
  }
  const yomi = canonicalYomiMap.get(profileUrl);
  if (yomi && yomi.trim().length > 0) {
    return toRomaji(yomi);
  }
  return explicitEnglish || '';
}

/** A past bout must never borrow names or readings from the current roster. */
export function createBoutNameResolver(monthKey: string, banzuke?: ArchiveBanzukeDocument) {
  if (monthKey === torikumiMonthKey) {
    return {
      shikona: canonicalShikona,
      english: (profileUrl: string, name: string, _yomi: string, explicitEnglish: string) =>
        canonicalEnglish(profileUrl, name, explicitEnglish),
    };
  }

  const rankings = [...(banzuke?.makuuchi ?? []), ...(banzuke?.juryo ?? [])];
  const historical = new Map(allRikishi(rankings).map((rikishi) => [rikishi.profileUrl, rikishi] as const));
  return {
    shikona: (profileUrl: string, name: string) => historical.get(profileUrl)?.name || name,
    english: (profileUrl: string, name: string, yomi: string, explicitEnglish: string) => {
      if (explicitEnglish.trim()) return explicitEnglish;
      const reading = yomi.trim() || historical.get(profileUrl)?.yomi?.trim()
        || (/^[ぁ-ゖァ-ヶー]+$/.test(name.trim()) ? name : '');
      return reading ? toRomaji(reading) : '';
    },
  };
}
