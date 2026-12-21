import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { createBoutNameResolver, divisionAnchorId } from '../lib/rikishi-display';
import SortToggle from './SortToggle';
import { type SortOrder, sortMatches } from '../lib/sorting';
import { type TorikumiArchiveDay, type TorikumiDataSet, type TorikumiDivisionDay, type TorikumiMatch } from '../lib/torikumi-data';
import { banzukeRikishiPath, extractRikishiIdFromProfileUrl, fetchRikishiMatchups } from '../lib/rikishi-profile';
import { buildMatchupWinsMap, type MatchupWinsMap } from '../lib/daily-highlights-data';
import MatchupPopup from './MatchupPopup';
import {
  getArchiveRouteConfigByMonthKey,
  getArchiveRouteConfigForDateKey,
  getAdjacentDay,
  getDayPath,
  isElapsedArchiveDay,
  stripTrailingSlash,
  type TorikumiPageMode,
} from '../lib/torikumi-routes';
import HomeLink from './HomeLink';
import AbsenteesNotice from './AbsenteesNotice';
import PageBreadcrumb from './PageBreadcrumb';
import '../torikumi/page.css';
import { formatDayHead } from '../lib/relative-date';
import { formatUpdatedAt } from '../lib/updated-at';
import { CURRENT_BASHO_ID } from '../lib/current-basho';
import { useArchiveDocument } from '../lib/use-archive-document';
import type { ArchiveBanzukeDocument } from '../lib/archive-types';
import { useMyRikishi } from '../lib/my-rikishi';
import {
  countMyRikishiMatches,
  filterSectionsByMyRikishi,
  loadMyRikishiFilterEnabled,
  matchInvolvesAbsent,
  matchInvolvesMyRikishi,
  saveMyRikishiFilterEnabled,
  type MyRikishiFilterSection,
} from '../lib/my-rikishi-filter';
import {
  buildMyRikishiShareText,
  buildXShareUrl,
  collectMyRikishiShareEntries,
  type MyRikishiShareLabels,
} from '../lib/torikumi-share';
import { toCanonicalUrl } from '../lib/site-url';
import { formatBashoTitle, getBashoHashtagToken } from '../lib/basho-meta';
import ManualRefreshButton from './ManualRefreshButton';
import { captureScrollPosition, SCROLL_RESTORE_EVENT, useScrollRestore } from '../lib/use-scroll-restore';
import { isTorikumiDataSet } from '../lib/torikumi-data-validate';
import YushoArasoiSection from './YushoArasoiSection';
import { computeYushoArasoi } from '../lib/yusho-arasoi';
import { torikumiMonthKey } from '../lib/torikumi-data';
import { makuuchiData } from '../lib/sumo-data';

const BOTTOM_TO_TOP_DIVISIONS: Array<'幕内' | '十両'> = ['十両', '幕内'];

function byDivision(day: { makuuchi: TorikumiDivisionDay; juryo: TorikumiDivisionDay }, division: '幕内' | '十両') {
  return division === '幕内' ? day.makuuchi.matches : day.juryo.matches;
}

function sectionMeta(day: { makuuchi: TorikumiDivisionDay; juryo: TorikumiDivisionDay }, division: '幕内' | '十両') {
  return division === '幕内' ? day.makuuchi : day.juryo;
}

type BoutNames = ReturnType<typeof createBoutNameResolver>;

function formatDayLabel(dayItem: TorikumiArchiveDay, isJa: boolean): string {
  if (isJa) return dayItem.label;
  if (dayItem.day === 1) return 'Day 1';
  if (dayItem.day === 15) return 'Senshuraku (Day 15)';
  return `Day ${dayItem.day}`;
}

function formatRecord(record?: { wins: number; losses: number; draws: number }): string {
  if (!record) return '';
  return `（${record.wins}勝${record.losses}敗${record.draws > 0 ? `${record.draws}休` : ''}）`;
}

function createRecordMap(banzuke: ArchiveBanzukeDocument): Map<string, { wins: number; losses: number; draws: number }> {
  const groups = [...banzuke.makuuchi, ...banzuke.juryo];
  const map = new Map<string, { wins: number; losses: number; draws: number }>();
  groups.forEach((group) => {
    [...group.east, ...group.west].forEach((rikishi) => {
      map.set(rikishi.profileUrl, {
        wins: rikishi.wins ?? 0,
        losses: rikishi.losses ?? 0,
        draws: rikishi.draws ?? 0,
      });
    });
  });
  return map;
}

function RikishiMatchName({ name, profileUrl, banzukePath, record }: { name: string; profileUrl: string; banzukePath: string; record?: { wins: number; losses: number; draws: number } }) {
  const { t } = useTranslation('common');
  const { isSaved } = useMyRikishi();
  const id = extractRikishiIdFromProfileUrl(profileUrl);
  const recordText = formatRecord(record);
  const isMyRikishi = id !== null && isSaved(id);

  const badge = isMyRikishi ? (
    <span className="my-rikishi-badge" aria-label={t('myRikishi.badgeLabel')}>
      <span className="my-rikishi-badge__icon" aria-hidden="true">★</span>
    </span>
  ) : null;

  if (!id) {
    return <div className="name">{name}{recordText}{badge}</div>;
  }

  return (
    <Link to={banzukeRikishiPath(banzukePath, id)} className="torikumi-rikishi-link">
      <span className="name">{name}{recordText}{badge}</span>
    </Link>
  );
}

function kimariteContent(match: TorikumiMatch, pendingLabel: string, names: BoutNames): React.ReactNode {
  if (match.kimarite === '未定' && !match.winner) {
    return <span className="kimarite-pending" aria-label={pendingLabel}>—</span>;
  }
  if (!match.winner) return match.kimarite;
  const winnerName = match.winner === 'east'
    ? names.shikona(match.eastProfileUrl, match.eastName)
    : names.shikona(match.westProfileUrl, match.westName);
  return `${match.kimarite}（${winnerName}）`;
}

function uniqueAbsentees(dayData: { makuuchi: TorikumiDivisionDay; juryo: TorikumiDivisionDay }) {
  const seen = new Set<number>();
  const matchParticipantIds = new Set<number>();
  const fusenLoserIds = new Set<number>();
  for (const division of [dayData.makuuchi, dayData.juryo]) {
    for (const match of division.matches) {
      const eastId = extractRikishiIdFromProfileUrl(match.eastProfileUrl);
      const westId = extractRikishiIdFromProfileUrl(match.westProfileUrl);
      if (eastId !== null) matchParticipantIds.add(eastId);
      if (westId !== null) matchParticipantIds.add(westId);
      if (match.kimarite === '不戦' && match.winner === 'east' && westId !== null) fusenLoserIds.add(westId);
      if (match.kimarite === '不戦' && match.winner === 'west' && eastId !== null) fusenLoserIds.add(eastId);
    }
  }
  const filterDivision = (entries: TorikumiDivisionDay['absentees']) => (entries ?? []).filter((entry) => {
    if (seen.has(entry.id)) return false;
    seen.add(entry.id);
    if (matchParticipantIds.has(entry.id) && !fusenLoserIds.has(entry.id)) return false;
    return true;
  });
  return {
    makuuchi: filterDivision(dayData.makuuchi.absentees),
    juryo: filterDivision(dayData.juryo.absentees),
  };
}

function hasAnyWinner(dayData: { makuuchi: TorikumiDivisionDay; juryo: TorikumiDivisionDay }) {
  return [dayData.makuuchi, dayData.juryo].some((division) =>
    division.matches.some((match) => Boolean(match.winner)),
  );
}

function hasAnyMatches(dayData: { makuuchi: TorikumiDivisionDay; juryo: TorikumiDivisionDay }) {
  return dayData.makuuchi.matches.length > 0 || dayData.juryo.matches.length > 0;
}

function getDisplaySortOrder(mode: TorikumiPageMode, division: '幕内' | '十両', sortOrder: SortOrder): SortOrder {
  if (mode === 'result' && division === '十両') {
    return sortOrder === 'asc' ? 'desc' : 'asc';
  }
  return sortOrder;
}

type UnifiedResultSection = {
  division: '幕内' | '十両';
  matches: TorikumiMatch[];
};

function getUnifiedResultSections(dayData: { makuuchi: TorikumiDivisionDay; juryo: TorikumiDivisionDay }): UnifiedResultSection[] {
  // 結果ページでは十両 → 幕内の順で結合し、十両の先頭取組(1)が最上段、横綱戦が最下段になるよう、
  // 各 division を boutNo 昇順で並べる。
  return BOTTOM_TO_TOP_DIVISIONS
    .map((division) => ({ division, matches: sortMatches(byDivision(dayData, division), 'asc') }))
    .filter((section) => section.matches.length > 0);
}

function renderUnifiedResultRows({
  sections,
  title,
  t,
  banzukePath,
  recordMap,
  names,
  absenteeIds,
  isSaved,
}: {
  sections: UnifiedResultSection[];
  title: string;
  t: ReturnType<typeof useTranslation>['t'];
  banzukePath: string;
  recordMap: Map<string, { wins: number; losses: number; draws: number }>;
  names: BoutNames;
  absenteeIds: Set<number>;
  isSaved: (id: number) => boolean;
}) {
  return (
    <div className="torikumi-table" role="table" aria-label={title}>
      <div className="torikumi-head" role="row">
        <div className="cell east" role="columnheader">{t('banzuke.east')}</div>
        <div className="cell kimarite" role="columnheader">{t('torikumi.day.kimariteResult')}</div>
        <div className="cell west" role="columnheader">{t('banzuke.west')}</div>
      </div>
      {sections.map(({ division, matches }) => (
        <React.Fragment key={`${title}-${division}`}>
          <div className="division-divider" role="row">
            <span role="rowheader">{t('torikumi.day.divisionMatchCount', { division, count: matches.length })}</span>
          </div>
          {matches.map((match) => {
            const isMyMatch = matchInvolvesMyRikishi(match, isSaved);
            return matchInvolvesAbsent(match, absenteeIds) ? (
              <div
                className={`torikumi-row torikumi-row-absent${isMyMatch ? ' is-my-rikishi-match' : ''}`}
                role="row"
                key={`${title}-${division}-${match.boutNo}`}
                id={divisionAnchorId(division, match.boutNo)}
                aria-label={t('torikumi.day.absentBout', { boutNo: match.boutNo })}
              >
                <div className="cell absent-placeholder" role="cell" />
                <div className="cell kimarite absent-placeholder" role="cell">{t('torikumi.day.absent')}</div>
                <div className="cell absent-placeholder" role="cell" />
              </div>
            ) : (
              <div
                className={`torikumi-row${isMyMatch ? ' is-my-rikishi-match' : ''}`}
                role="row"
                key={`${title}-${division}-${match.boutNo}`}
                id={divisionAnchorId(division, match.boutNo)}
              >
                <div className={`cell east rikishi-card ${match.winner === 'east' ? 'winner' : ''}`} role="cell">
                  {match.winner === 'east' ? <span className="winner-badge">{t('torikumi.day.winner')}</span> : null}
                  <RikishiMatchName name={names.shikona(match.eastProfileUrl, match.eastName)} profileUrl={match.eastProfileUrl} banzukePath={banzukePath} record={recordMap.get(match.eastProfileUrl)} />
                  <div className="english">{names.english(match.eastProfileUrl, match.eastName, match.eastYomi, match.eastEnglish)}</div>
                </div>
                <div className={`cell kimarite kimarite-value ${match.winner ? `winner-${match.winner}` : ''}`} role="cell">
                  {kimariteContent(match, t('torikumi.day.kimaritePending'), names)}
                </div>
                <div className={`cell west rikishi-card ${match.winner === 'west' ? 'winner' : ''}`} role="cell">
                  {match.winner === 'west' ? <span className="winner-badge">{t('torikumi.day.winner')}</span> : null}
                  <RikishiMatchName name={names.shikona(match.westProfileUrl, match.westName)} profileUrl={match.westProfileUrl} banzukePath={banzukePath} record={recordMap.get(match.westProfileUrl)} />
                  <div className="english">{names.english(match.westProfileUrl, match.westName, match.westYomi, match.westEnglish)}</div>
                </div>
              </div>
            );
          })}
        </React.Fragment>
      ))}
    </div>
  );
}

function getVisibleDayData(
  day: TorikumiArchiveDay,
  archive: { scheduleDays?: TorikumiArchiveDay[] },
  mode: TorikumiPageMode,
): { data: { makuuchi: TorikumiDivisionDay; juryo: TorikumiDivisionDay }; source: 'result' | 'schedule' } {
  if (mode !== 'result' || day.status !== 'pending' || hasAnyMatches(day.data)) {
    return { data: day.data, source: mode };
  }
  if (isElapsedArchiveDay(day)) {
    return { data: day.data, source: 'result' };
  }

  const scheduleDay = (archive.scheduleDays ?? []).find((candidate) => candidate.pathDate === day.pathDate);
  if (!scheduleDay || !hasAnyMatches(scheduleDay.data)) {
    return { data: day.data, source: 'result' };
  }

  return { data: scheduleDay.data, source: 'schedule' };
}

function TorikumiTable({
  title,
  dayData,
  sections,
  mode,
  sortOrder,
  t,
  banzukePath,
  recordMap,
  names,
  absenteeIds,
  myRikishiOnly,
  isSaved,
  matchupWinsMap,
  bashoTitle,
  dayLabel,
  monthKey,
  bashoName,
  language = 'ja',
}: {
  title: string;
  dayData: { makuuchi: TorikumiDivisionDay; juryo: TorikumiDivisionDay };
  sections: MyRikishiFilterSection[];
  mode: TorikumiPageMode;
  sortOrder: SortOrder;
  t: ReturnType<typeof useTranslation>['t'];
  banzukePath: string;
  recordMap: Map<string, { wins: number; losses: number; draws: number }>;
  names: BoutNames;
  absenteeIds: Set<number>;
  myRikishiOnly: boolean;
  isSaved: (id: number) => boolean;
  matchupWinsMap?: MatchupWinsMap;
  bashoTitle?: string;
  dayLabel?: string;
  monthKey?: string;
  bashoName?: string;
  language?: string;
}) {
  if (mode === 'result') {
    return (
      <section className="division-section">
        <h2>{title}</h2>
        {myRikishiOnly && sections.length === 0 ? (
          <div className="empty-division-message">
            {t('torikumi.day.noMyRikishiMatches')}
          </div>
        ) : sections.length === 0 ? (
          <div className="empty-division-message">
            {t('torikumi.day.resultNotUpdated', { division: '十両' })}
          </div>
        ) : (
          renderUnifiedResultRows({ sections, title, t, banzukePath, recordMap, names, absenteeIds, isSaved })
        )}
      </section>
    );
  }

  return (
    <section className="division-section">
      <h2>{title}</h2>
      {BOTTOM_TO_TOP_DIVISIONS.map((division) => {
        const meta = sectionMeta(dayData, division);
        const section = sections.find((candidate) => candidate.division === division);
        const matches = sortMatches(section?.matches ?? [], getDisplaySortOrder(mode, division, sortOrder));

        return (
          <div key={`${title}-${division}`}>
            <h3>{t('torikumi.day.divisionMatchCount', { division, count: matches.length })}</h3>
            <p className="status-message">{formatDayHead(meta.dayHead, language)}</p>
            {myRikishiOnly && matches.length === 0 ? (
              <div className="empty-division-message">
                {t('torikumi.day.noMyRikishiMatchesInDivision', { division })}
              </div>
            ) : matches.length === 0 ? (
              <div className="empty-division-message">
                {t('torikumi.day.scheduleNotUpdated', { division })}
              </div>
            ) : (
              <div className="torikumi-table" role="table" aria-label={`${title} ${division}`}>
                <div className="torikumi-head" role="row">
                  <div className="cell east" role="columnheader">{t('banzuke.east')}</div>
                  <div className="cell kimarite" role="columnheader">{t('torikumi.day.kimariteSchedule')}</div>
                  <div className="cell west" role="columnheader">{t('banzuke.west')}</div>
                </div>
                {matches.map((match: TorikumiMatch) => {
                  const isMyMatch = matchInvolvesMyRikishi(match, isSaved);
                  return matchInvolvesAbsent(match, absenteeIds) ? (
                    <div
                      className={`torikumi-row torikumi-row-absent${isMyMatch ? ' is-my-rikishi-match' : ''}`}
                      role="row"
                      key={`${title}-${division}-${match.boutNo}`}
                      id={divisionAnchorId(division, match.boutNo)}
                      aria-label={t('torikumi.day.absentBout', { boutNo: match.boutNo })}
                    >
                      <div className="cell absent-placeholder" role="cell" />
                      <div className="cell kimarite absent-placeholder" role="cell">{t('torikumi.day.absent')}</div>
                      <div className="cell absent-placeholder" role="cell" />
                    </div>
                  ) : (
                    <div
                      className={`torikumi-row${isMyMatch ? ' is-my-rikishi-match' : ''}`}
                      role="row"
                      key={`${title}-${division}-${match.boutNo}`}
                      id={divisionAnchorId(division, match.boutNo)}
                    >
                      <div className={`cell east rikishi-card ${match.winner === 'east' ? 'winner' : ''}`} role="cell">
                        <RikishiMatchName name={names.shikona(match.eastProfileUrl, match.eastName)} profileUrl={match.eastProfileUrl} banzukePath={banzukePath} record={recordMap.get(match.eastProfileUrl)} />
                        <div className="english">{names.english(match.eastProfileUrl, match.eastName, match.eastYomi, match.eastEnglish)}</div>
                      </div>
                      <div className={`cell kimarite kimarite-value ${match.winner && match.kimarite === '不戦' ? `winner-${match.winner}` : ''}`} role="cell">
                        {match.winner ? (
                          kimariteContent(match, t('torikumi.day.kimaritePending'), names)
                        ) : (
                          <MatchupPopup
                            eastId={extractRikishiIdFromProfileUrl(match.eastProfileUrl)}
                            westId={extractRikishiIdFromProfileUrl(match.westProfileUrl)}
                            eastName={names.shikona(match.eastProfileUrl, match.eastName)}
                            westName={names.shikona(match.westProfileUrl, match.westName)}
                            matchupWinsMap={matchupWinsMap ?? new Map()}
                            bashoTitle={bashoTitle}
                            dayLabel={dayLabel}
                            monthKey={monthKey}
                            bashoName={bashoName}
                          />
                        )}
                      </div>
                      <div className={`cell west rikishi-card ${match.winner === 'west' ? 'winner' : ''}`} role="cell">
                        <RikishiMatchName name={names.shikona(match.westProfileUrl, match.westName)} profileUrl={match.westProfileUrl} banzukePath={banzukePath} record={recordMap.get(match.westProfileUrl)} />
                        <div className="english">{names.english(match.westProfileUrl, match.westName, match.westYomi, match.westEnglish)}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}

// Determine which archive to use based on pathDate
function getArchiveForPath(pathDate: string) {
  const config = getArchiveRouteConfigForDateKey(pathDate);
  if (config) {
    return {
      monthKey: config.monthKey,
      archive: config.archive,
      resultPath: config.resultPath,
      schedulePath: config.schedulePath,
      banzukePath: config.banzukePath,
    };
  }

  const fallback = getArchiveRouteConfigByMonthKey(CURRENT_BASHO_ID);
  if (!fallback) {
    throw new Error(`Missing default archive route config for ${CURRENT_BASHO_ID}`);
  }

  return {
    monthKey: fallback.monthKey,
    archive: fallback.archive,
    resultPath: fallback.resultPath,
    schedulePath: fallback.schedulePath,
    banzukePath: fallback.banzukePath,
  };
}

function getMokufudaLabel(dayNumber: number, isJa: boolean): { main: string; sub?: string } {
  if (isJa) {
    if (dayNumber === 1) return { main: '初', sub: '日' };
    if (dayNumber === 8) return { main: '中', sub: '日' };
    if (dayNumber === 15) return { main: '楽', sub: '日' };
    return { main: `${dayNumber}`, sub: '日' };
  }
  return { main: `${dayNumber}`, sub: 'D' };
}

function TorikumiDayBar({
  archive,
  currentDay,
  mode,
  t,
  isJa,
}: {
  archive: { resultDays?: TorikumiArchiveDay[]; scheduleDays?: TorikumiArchiveDay[] };
  currentDay: TorikumiArchiveDay;
  mode: TorikumiPageMode;
  t: ReturnType<typeof useTranslation>['t'];
  isJa: boolean;
}) {
  const days = (mode === 'result' ? archive.resultDays : archive.scheduleDays) ?? archive.resultDays ?? [];
  const activeRef = React.useRef<HTMLAnchorElement | null>(null);

  React.useEffect(() => {
    if (activeRef.current && typeof activeRef.current.scrollIntoView === 'function') {
      activeRef.current.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
    }
  }, [currentDay.pathDate]);

  return (
    <nav className="torikumi-day-bar" aria-label={t('torikumi.day.dayNavigationLabel')}>
      <div className="torikumi-day-bar__scroll">
        {days.map((dayItem) => {
          const isActive = dayItem.pathDate === currentDay.pathDate;
          const dayNo = dayItem.day ?? (days.indexOf(dayItem) + 1);
          const { main, sub } = getMokufudaLabel(dayNo, isJa);
          const isPending = dayItem.status === 'pending';

          return (
            <Link
              key={dayItem.pathDate}
              to={getDayPath(dayItem, mode)}
              ref={isActive ? activeRef : undefined}
              className={`mokufuda-chip${isActive ? ' active' : ''}${isPending ? ' pending' : ''}`}
              aria-current={isActive ? 'page' : undefined}
              title={t('a11y.dayChipTitle', { day: dayItem.label, mode: t(mode === 'result' ? 'a11y.dayModeResult' : 'a11y.dayModeSchedule') })}
            >
              <span className="mokufuda-chip__main">{main}</span>
              <span className="mokufuda-chip__sub">{sub}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export default function TorikumiDayPage({ day, mode }: { day: TorikumiArchiveDay; mode: TorikumiPageMode }) {
  const [sortOrder, setSortOrder] = React.useState<SortOrder>('asc');
  // マイ力士（推し）フィルターの ON/OFF は端末に保持する（既定は OFF）。
  const [myRikishiOnly, setMyRikishiOnly] = React.useState(() => loadMyRikishiFilterEnabled());
  const { isSaved, ids } = useMyRikishi();
  const { t, i18n } = useTranslation('common');
  const { monthKey, archive: initialArchive, resultPath, schedulePath, banzukePath } = getArchiveForPath(day.pathDate);
  const archiveState = useArchiveDocument(monthKey);
  const [liveData, setLiveData] = React.useState<TorikumiDataSet | null>(null);
  const archive = liveData ?? initialArchive;
  const { pathname } = useLocation();
  const strippedPathname = stripTrailingSlash(pathname);
  useScrollRestore(strippedPathname);
  const handleRefresh = React.useCallback(async (): Promise<{ updated: boolean }> => {
    captureScrollPosition(strippedPathname);
    // CDN ミスや回線遅延で fetch がハングしても、ボタンが loading のまま固まらないよう
    // 8 秒経ったら AbortController で打ち切る (catch で error 状態 → 3 秒で idle に復帰)。
    // Workbox `NetworkFirst` (vite.config.ts) は SW 内で `request.signal` を尊重しない場合が
    // あるため、AbortController だけに依存せず `Promise.race` で 8 秒の reject も同時に走らせ、
    // どちらが先に起きても error 状態に遷移するように二重化する。
    const REFRESH_TIMEOUT_MS = 8000;
    const abortController = new AbortController();
    let timeoutId = 0;
    const fetchPromise = (async (): Promise<TorikumiDataSet> => {
      const response = await fetch('/api/v1/torikumi.json', {
        cache: 'no-store',
        signal: abortController.signal,
      });
      if (!response.ok) {
        throw new Error(`Torikumi refresh failed: ${response.status}`);
      }
      const payload: unknown = await response.json();
      if (!isTorikumiDataSet(payload)) {
        throw new Error('Torikumi dataset shape mismatch');
      }
      return payload;
    })();
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = window.setTimeout(
        () => reject(new Error(`Torikumi refresh timed out after ${REFRESH_TIMEOUT_MS}ms`)),
        REFRESH_TIMEOUT_MS,
      );
    });
    try {
      const payload = await Promise.race([fetchPromise, timeoutPromise]);
      // `/api/v1/torikumi.json` always serves the current basho. Never replace a
      // past archive with it; the archived day page must stay internally consistent.
      const updated = monthKey === torikumiMonthKey && (mode === 'result'
        ? payload.resultUpdatedAt !== archive.resultUpdatedAt
        : payload.scheduleUpdatedAt !== archive.scheduleUpdatedAt);
      if (updated) {
        setLiveData(payload);
        window.dispatchEvent(new CustomEvent(SCROLL_RESTORE_EVENT));
      }
      return { updated };
    } finally {
      window.clearTimeout(timeoutId);
      // fetchPromise が走り続ける場合に備え、abort も明示的に呼ぶ (二重発火しても安全)。
      abortController.abort();
    }
  }, [strippedPathname, archive, mode, monthKey]);
  const bashoTitle = formatBashoTitle({ year: archive.year, bashoName: archive.bashoName, monthKey }, i18n.language);
  const prevDay = getAdjacentDay(day, mode, 'prev');
  const nextDay = getAdjacentDay(day, mode, 'next');
  // After a manual refresh, read the day being viewed from the refreshed
  // dataset. The `day` prop still points at the build-time archive, so
  // without this the table kept showing the pre-refresh bouts.
  const currentDay = liveData
    ? (mode === 'result' ? liveData.resultDays : liveData.scheduleDays)
        ?.find((candidate) => candidate.pathDate === day.pathDate) ?? day
    : day;
  const visibleDay = getVisibleDayData(currentDay, archive, mode);
  const visibleDayData = visibleDay.data;
  const isJa = i18n.language.startsWith('ja');

  const showingSchedule = mode !== 'result' || visibleDay.source === 'schedule' || !hasAnyWinner(visibleDayData);
  const modeLabel = showingSchedule
    ? t('torikumi.day.modeSchedule')
    : t('torikumi.day.modeResult');
  const dayTitleLabel = isJa ? `${day.label}の${modeLabel.trim()}` : `${formatDayLabel(day, false)}${modeLabel}`;
  const dayHeadLabel = isJa ? formatDayHead(day.dayHead, 'ja') : t('torikumi.day.dayHead', { day: day.day });
  const absentees = uniqueAbsentees(visibleDayData);
  const absenteeIds = React.useMemo(() => {
    const ids = new Set<number>();
    for (const division of [visibleDayData.makuuchi, visibleDayData.juryo]) {
      for (const entry of division.absentees ?? []) {
        ids.add(entry.id);
      }
    }
    return ids;
  }, [visibleDayData]);
  const updatedAt = showingSchedule ? archive.scheduleUpdatedAt : archive.resultUpdatedAt;
  const recordMap = React.useMemo(
    () => (archiveState.document ? createRecordMap(archiveState.document.banzuke) : new Map()),
    [archiveState.document],
  );
  const names = React.useMemo(
    () => createBoutNameResolver(monthKey, archiveState.document?.banzuke),
    [monthKey, archiveState.document],
  );
  const yushoSummary = React.useMemo(() => {
    if (mode !== 'result') return null;
    const makuuchiBanzuke = archiveState.document?.banzuke.makuuchi
      ?? (monthKey === torikumiMonthKey ? makuuchiData : undefined);
    return computeYushoArasoi({
      archive,
      targetDay: day.day,
      makuuchiBanzuke,
      visibleDayData,
      resolveShikona: names.shikona,
    });
  }, [mode, archive, day.day, archiveState.document, monthKey, visibleDayData, names]);

  // マイ力士（推し）フィルター。マイ力士が未登録のときは絞り込めないため無効扱いにする。
  const hasMyRikishi = ids.length > 0;
  const filterEnabled = myRikishiOnly && hasMyRikishi;
  const allSections = React.useMemo(() => getUnifiedResultSections(visibleDayData), [visibleDayData]);
  const sections = React.useMemo(
    () => (filterEnabled ? filterSectionsByMyRikishi(allSections, isSaved) : allSections),
    [allSections, filterEnabled, isSaved],
  );
  const myRikishiMatchCount = React.useMemo(
    () => (filterEnabled ? countMyRikishiMatches(allSections, isSaved) : 0),
    [allSections, filterEnabled, isSaved],
  );
  const handleFilterToggle = React.useCallback((next: boolean) => {
    setMyRikishiOnly(next);
    saveMyRikishiFilterEnabled(next);
  }, []);

  // X シェア。表示中のマイ力士が関わる取組から投稿文を生成する。
  const shareEntries = React.useMemo(
    () => (filterEnabled
      ? collectMyRikishiShareEntries({ sections, isSaved, absenteeIds, resolveShikona: names.shikona })
      : []),
    [sections, filterEnabled, isSaved, absenteeIds, names],
  );
  const shareLabels: MyRikishiShareLabels = {
    resultWin: t('torikumi.day.shareResultWin'),
    resultLoss: t('torikumi.day.shareResultLoss'),
    matchup: t('torikumi.day.shareMatchup'),
    more: t('torikumi.day.shareMore'),
  };
  const shareText = buildMyRikishiShareText({
    entries: shareEntries,
    header: `${bashoTitle} ${day.label}`,
    labels: shareLabels,
    hashtagLine: t('torikumi.day.shareHashtags', {
      basho: getBashoHashtagToken(monthKey, archive.bashoName, i18n.language.startsWith('en') ? 'en' : 'ja'),
    }),
  });
  // 共有 URL は正規 URL のみ。絞込パラメータは付けない（受け手の端末に推し情報がないため）。
  const shareHref = buildXShareUrl(shareText, toCanonicalUrl(getDayPath(day, mode)));

  const [matchupWinsMap, setMatchupWinsMap] = React.useState<MatchupWinsMap>(() => new Map());

  React.useEffect(() => {
    if (mode !== 'schedule') return;

    const pairs: Array<[number, number]> = [];
    for (const division of [visibleDayData.makuuchi, visibleDayData.juryo]) {
      for (const match of division.matches) {
        const eastId = extractRikishiIdFromProfileUrl(match.eastProfileUrl);
        const westId = extractRikishiIdFromProfileUrl(match.westProfileUrl);
        if (eastId !== null && westId !== null) {
          pairs.push([eastId, westId]);
        }
      }
    }

    if (pairs.length === 0) return;

    let cancelled = false;
    fetchRikishiMatchups().then((matchupData) => {
      if (cancelled) return;
      setMatchupWinsMap(buildMatchupWinsMap(matchupData, pairs));
    }).catch((err) => {
      console.error('Failed to load rikishi matchups:', err);
    });

    return () => {
      cancelled = true;
    };
  }, [mode, visibleDayData]);

  return (
    <div className="torikumi-page">
      <header className="torikumi-header">
        <div className="site-header-top-row">
          <nav className="site-header-nav" aria-label={t('global.siteNavigation')}>
            <HomeLink placement="header" />
          </nav>
          <div className="site-header-heading-group">
            <h1 className="site-header-title">{bashoTitle}{modeLabel}</h1>
            <span className="page-subtitle">{dayHeadLabel}</span>
          </div>
        </div>
        {absentees.makuuchi.length > 0 || absentees.juryo.length > 0 ? (
          <div className="site-header-desc-row">
            <AbsenteesNotice groups={absentees} />
          </div>
        ) : null}
        <div className="site-header-meta-row">
          {mode === 'schedule' ? (
            <div className="torikumi-update-meta" role="status">
              <p>{t('torikumi.day.lastUpdated', { date: formatUpdatedAt(updatedAt, i18n.language) })}</p>
              <p className="torikumi-update-meta__source">{t('torikumi.day.scheduleSource')}</p>
            </div>
          ) : (
            <p>{t('torikumi.day.updateDate', { date: formatUpdatedAt(updatedAt, i18n.language) })}</p>
          )}
        </div>
      </header>

      <main className="torikumi-main">
        <div className="torikumi-top-toolbar">
          <PageBreadcrumb
            ariaLabel={t('rikishi.breadcrumbLabel')}
            items={[
              { label: t('global.homeLink'), href: '/' },
              { label: bashoTitle, href: mode === 'result' ? resultPath : schedulePath },
              { label: dayHeadLabel },
            ]}
          />
          <nav className="archive-nav" aria-label={t('a11y.pagePrimaryLinks', { mode: modeLabel })}>
            <Link to={mode === 'result' ? resultPath : schedulePath} className="archive-link">{t('archives.list')}</Link>
            <Link to={banzukePath} className="archive-link">{t('archives.banzuke')}</Link>
          </nav>
        </div>

        {/* 15-day Mokufuda navigation bar */}
        <TorikumiDayBar
          archive={archive}
          currentDay={day}
          mode={mode}
          t={t}
          isJa={isJa}
        />

        <section className="day-summary-card day-summary-card--compact">
          <div className="day-summary-card__info">
            <h2 className="day-summary-card__title">{dayTitleLabel}</h2>
            <div className="torikumi-status-row">
              {day.status === 'pending' ? <span className="status-message warning">{day.statusMessage}</span> : null}
              <ManualRefreshButton onRefresh={handleRefresh} />
            </div>
            {mode === 'result' && visibleDay.source === 'schedule' ? (
              <aside className="torikumi-fallback-banner" role="status">
                <p className="torikumi-fallback-banner__text">{t('torikumi.day.fallbackNotice')}</p>
                <Link to={getDayPath(day, 'schedule')} className="torikumi-fallback-banner__link">
                  {t('torikumi.day.fallbackSwitchToSchedule')} →
                </Link>
              </aside>
            ) : null}
            {!hasMyRikishi ? (
              <p className="my-rikishi-filter-hint">
                {t('torikumi.day.filterMyRikishiHint')}{' '}
                <Link to="/my-rikishi/">{t('torikumi.day.filterMyRikishiRegisterLink')}</Link>
              </p>
            ) : null}
          </div>
          <div className="day-summary-card__actions">
            {visibleDayData.makuuchi.matches.length > 0 && visibleDayData.juryo.matches.length > 0 ? (
              <a href="#bout-makuuchi-1" className="torikumi-quick-jump">
                {t('torikumi.day.jumpToMakuuchi')}
              </a>
            ) : null}
            <button
              type="button"
              className={`my-rikishi-filter-btn${filterEnabled ? ' active' : ''}`}
              onClick={() => handleFilterToggle(!filterEnabled)}
              aria-pressed={filterEnabled}
              disabled={!hasMyRikishi}
            >
              <span>{t('torikumi.day.filterMyRikishi')}</span>
              <span className="my-rikishi-filter-btn__alias">
                {filterEnabled ? t('torikumi.day.filterShowAllAlias') : t('torikumi.day.filterMyRikishiAlias')}
              </span>
            </button>
            {filterEnabled ? (
              <>
                <span className="my-rikishi-filter-count">
                  {t('torikumi.day.filterMyRikishiCount', { count: myRikishiMatchCount })}
                </span>
                {shareEntries.length > 0 ? (
                  <a
                    className="my-rikishi-share-btn"
                    href={shareHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={t('torikumi.day.shareOnXLabel')}
                  >
                    {t('torikumi.day.shareOnX')}
                  </a>
                ) : null}
              </>
            ) : null}
            <nav className="pager-nav pager-nav--inline" aria-label={t('torikumi.day.pagerNavAria', { mode: modeLabel.trim() })}>
              <span>{prevDay ? <Link to={getDayPath(prevDay, mode)}>← {formatDayLabel(prevDay, isJa)}</Link> : t('torikumi.day.prevDayNone')}</span>
              <span>{nextDay ? <Link to={getDayPath(nextDay, mode)}>{formatDayLabel(nextDay, isJa)} →</Link> : t('torikumi.day.nextDayNone')}</span>
            </nav>
          </div>
        </section>

        {mode === 'schedule' && (
          <section className="sort-toolbar-section">
            <SortToggle value={sortOrder} onChange={setSortOrder} label={t('torikumi.day.sortLabel', { mode: modeLabel })} />
          </section>
        )}

        {yushoSummary ? (
          <YushoArasoiSection summary={yushoSummary} banzukePath={banzukePath} />
        ) : null}

        <TorikumiTable
          title={dayTitleLabel}
          dayData={visibleDayData}
          sections={sections}
          mode={mode}
          sortOrder={sortOrder}
          t={t}
          banzukePath={banzukePath}
          recordMap={recordMap}
          names={names}
          absenteeIds={absenteeIds}
          myRikishiOnly={filterEnabled}
          isSaved={isSaved}
          matchupWinsMap={matchupWinsMap}
          bashoTitle={bashoTitle}
          dayLabel={formatDayLabel(day, isJa)}
          monthKey={monthKey}
          bashoName={archive.bashoName}
          language={i18n.language}
        />

      </main>

      <footer className="torikumi-footer">
        <nav aria-label={t('a11y.pageFooterLinks', { mode: modeLabel })}>
          <HomeLink placement="footer" />
          <span> | </span>
          <Link to={resultPath}>{t('archives.result')}</Link>
          <span> | </span>
          <Link to={schedulePath}>{t('archives.schedule')}</Link>
          <span> | </span>
          <a href="https://x.com/daisuke" target="_blank" rel="noopener noreferrer">{t('torikumi.day.footerDaisuke')}</a>
          <span> | </span>
          <a href="https://github.com/dai/o-sumo" target="_blank" rel="noopener noreferrer">{t('torikumi.day.footerGithub')}</a>
        </nav>
      </footer>
    </div>
  );
}
