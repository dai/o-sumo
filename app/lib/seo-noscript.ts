/**
 * Server-side and build-time SEO body builders for initial HTML.
 *
 * Used in two places:
 * - Build-time static HTML generation (`scripts/build_static_html.ts`) embeds
 *   `<div id="seo-static-content" class="sr-only" data-o-sumo-seo="static">`
 *   into per-route HTML files so static HTML extractors and crawlers read full
 *   page text without altering the SPA layout.
 * - Cloudflare Pages Functions middleware (`functions/_middleware.ts`) injects
 *   `<noscript data-o-sumo-seo="noscript">` as fallback markup for dynamic routes.
 */

import { KIMARITE_LIST, type Kimarite } from './kimarite-data';
import { CURRENT_BASHO_ID } from './current-basho';
import { archiveJsonPath, isArchiveDocument, type ArchiveDocument } from './archive-types';
import { formatUpdatedAt } from './updated-at';
import type { TorikumiDataSet } from './torikumi-data';
import {
  getAllArchiveRouteConfigs,
  getArchiveRouteConfigByMonthKey,
  getArchiveRouteConfigForDateKey,
  getArchiveRouteConfigForPathname,
  getDayPath,
} from './torikumi-routes';

export interface SeoNoscriptContext {
  /** Fetch a JSON document under `/api/v1/*` and return the parsed value, or null on error. */
  fetchJson: (path: string) => Promise<unknown>;
}

interface BanzukeDocument {
  bashoName: string;
  year: string;
  updatedAt: string;
  makuuchi: BanzukeGroup[];
  juryo: BanzukeGroup[];
}

interface BanzukeGroup {
  title: string;
  east: BanzukeRikishi[];
  west: BanzukeRikishi[];
}

interface BanzukeRikishi {
  id: number;
  name: string;
  yomi: string;
  rank: string;
  side: 'east' | 'west';
  wins?: number;
  losses?: number;
  draws?: number;
}

interface RikishiIndex {
  updatedAt: string;
  rikishi: Array<{ id: number; name: string; yomi: string; currentRank: string }>;
}

interface RikishiDetail {
  id: number;
  name?: string;
  yomi?: string;
  currentRank?: string;
  birthDate?: string;
  height?: number;
  weight?: number;
  shusshin?: string;
  debut?: string;
  updatedAt?: string;
  careerStats?: { wins?: number; losses?: number; draws?: number };
}

interface OfficialsIndex {
  retrievedAt: string;
  officials: Array<{
    id: number;
    name: string;
    yomi: string;
    rank: string;
    realName?: string;
    affiliation?: string;
  }>;
}

interface OfficialDetail {
  id: number;
  name?: string;
  yomi?: string;
  rank?: string;
  realName?: string;
  affiliation?: string;
  birthDate?: string;
  birthplace?: string;
  adoptedAt?: string;
  retrievedAt?: string;
  nameHistory?: string[];
}

interface MatchRow {
  division: string;
  boutNo: number;
  eastName: string;
  eastYomi: string;
  eastRank: string;
  eastProfileUrl: string;
  westName: string;
  westYomi: string;
  westRank: string;
  westProfileUrl: string;
  kimarite: string;
  winner?: 'east' | 'west' | null;
}

interface DayData {
  makuuchi?: { matches?: MatchRow[] };
  juryo?: { matches?: MatchRow[] };
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => {
    switch (char) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      case "'":
        return '&#39;';
      default:
        return char;
    }
  });
}

function isRikishiEntry(value: unknown): value is BanzukeRikishi {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === 'number' &&
    Number.isInteger(v.id) &&
    typeof v.name === 'string' &&
    (v.side === 'east' || v.side === 'west')
  );
}

function isBanzukeGroup(value: unknown): value is BanzukeGroup {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.title === 'string' &&
    Array.isArray(v.east) &&
    Array.isArray(v.west) &&
    v.east.every(isRikishiEntry) &&
    v.west.every(isRikishiEntry)
  );
}

function isBanzukeDocument(value: unknown): value is BanzukeDocument {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.bashoName === 'string' &&
    typeof v.year === 'string' &&
    Array.isArray(v.makuuchi) &&
    Array.isArray(v.juryo) &&
    v.makuuchi.every(isBanzukeGroup) &&
    v.juryo.every(isBanzukeGroup)
  );
}

function isRikishiIndex(value: unknown): value is RikishiIndex {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return typeof v.updatedAt === 'string' && Array.isArray(v.rikishi);
}

function isOfficialsIndex(value: unknown): value is OfficialsIndex {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return Array.isArray(v.officials);
}

function isTorikumiDataSet(value: unknown): value is TorikumiDataSet {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.bashoName === 'string' &&
    typeof v.year === 'string' &&
    (Array.isArray(v.resultDays) || Array.isArray(v.scheduleDays))
  );
}

function buildBanzukeRikishiIndex(banzuke: BanzukeDocument): Map<number, { name: string; yomi: string }> {
  const map = new Map<number, { name: string; yomi: string }>();
  for (const division of [banzuke.makuuchi, banzuke.juryo]) {
    for (const group of division) {
      for (const side of [group.east, group.west]) {
        for (const r of side) {
          if (!map.has(r.id)) map.set(r.id, { name: r.name, yomi: r.yomi });
        }
      }
    }
  }
  return map;
}

function extractIdFromProfileUrl(url: string): number | null {
  const match = url.match(/\/profile\/(\d+)\/?/);
  return match ? Number(match[1]) : null;
}

function resolveRikishiName(
  id: number | null,
  index: Map<number, { name: string; yomi: string }>,
  fallback: string,
): string {
  if (id === null) return fallback;
  const r = index.get(id);
  return r ? r.name : fallback;
}

function wrapNoscript(innerHtml: string): string {
  return `<noscript data-o-sumo-seo="noscript">${innerHtml}</noscript>`;
}

function wrapStaticContainer(innerHtml: string): string {
  return `<div id="seo-static-content" class="sr-only" data-o-sumo-seo="static">${innerHtml}</div>`;
}

function renderUpdated(updatedAt: string | undefined): string {
  if (!updatedAt) return '';
  return `<p class="seo-noscript-updated">更新: <time datetime="${escapeHtml(updatedAt)}">${escapeHtml(formatUpdatedAt(updatedAt))}</time></p>`;
}

function renderDefinitionList(rows: Array<[string, string | undefined]>): string {
  const items = rows
    .filter((entry): entry is [string, string] => Boolean(entry[1] && entry[1].trim()))
    .map(([label, value]) => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`)
    .join('');
  return items ? `<dl>${items}</dl>` : '';
}

function renderKimariteList(): string {
  const order = ['kihon', 'nage', 'kake', 'hineri', 'sori', 'tokushu'] as const;
  const labels: Record<(typeof order)[number], string> = {
    kihon: '基本',
    nage: '投げ',
    kake: '掛け',
    hineri: '捻り',
    sori: '反り',
    tokushu: '特殊',
  };
  const grouped = new Map<string, Kimarite[]>();
  for (const entry of KIMARITE_LIST) {
    const list = grouped.get(entry.category) ?? [];
    list.push(entry);
    grouped.set(entry.category, list);
  }
  const sections: string[] = [];
  for (const key of order) {
    const list = grouped.get(key);
    if (!list || list.length === 0) continue;
    const items = list
      .map(
        (entry) =>
          `<li>${escapeHtml(entry.nameJa)}（${escapeHtml(entry.reading)} / ${escapeHtml(entry.romaji)}）: ${escapeHtml(entry.descriptionJa)}</li>`,
      )
      .join('');
    sections.push(`<section><h2>${escapeHtml(labels[key])}</h2><ul>${items}</ul></section>`);
  }
  return sections.join('');
}

function bashoHeading(monthKey: string): string {
  return `${monthKey.slice(0, 4)}年${Number(monthKey.slice(4, 6))}月場所`;
}

function renderArchives(): string {
  // Same route configs the sitemap uses, so every basho with data is linked.
  return getAllArchiveRouteConfigs()
    .map((config) => {
      const items = [
        `<li><a href="${escapeHtml(config.banzukePath)}">番付</a></li>`,
        `<li><a href="${escapeHtml(config.resultPath)}">取組・星取表</a></li>`,
        `<li><a href="${escapeHtml(config.schedulePath)}">取組予定</a></li>`,
      ].join('');
      return `<section><h2>${escapeHtml(bashoHeading(config.monthKey))}</h2><ul>${items}</ul></section>`;
    })
    .join('');
}

async function renderRikishiList(ctx: SeoNoscriptContext): Promise<string> {
  const payload = await ctx.fetchJson('/api/v1/rikishi.json');
  if (!isRikishiIndex(payload)) return '';
  const rankOrder = ['横綱', '大関', '関脇', '小結', '前頭', '十両', '幕下', '三段目', '序二段', '序の口'];
  const grouped = new Map<string, RikishiIndex['rikishi']>();
  for (const rikishi of payload.rikishi) {
    const list = grouped.get(rikishi.currentRank) ?? [];
    list.push(rikishi);
    grouped.set(rikishi.currentRank, list);
  }
  const sections: string[] = [];
  const sortedRanks = [...grouped.keys()].sort((a, b) => {
    const ai = rankOrder.indexOf(a);
    const bi = rankOrder.indexOf(b);
    if (ai === -1 && bi === -1) return a.localeCompare(b, 'ja');
    if (ai === -1) return 1;
    if (bi === -1) return -1;
    return ai - bi;
  });
  for (const rank of sortedRanks) {
    const list = grouped.get(rank)!;
    const items = list
      .map(
        (r) =>
          `<li><a href="/rikishi/${r.id}/">${escapeHtml(r.name)}</a>（${escapeHtml(r.yomi)} / ${escapeHtml(r.currentRank)}）</li>`,
      )
      .join('');
    sections.push(`<section><h2>${escapeHtml(rank)}</h2><ul>${items}</ul></section>`);
  }
  return `<p class="seo-noscript-updated">更新: <time datetime="${escapeHtml(payload.updatedAt)}">${escapeHtml(formatUpdatedAt(payload.updatedAt))}</time></p>${sections.join('')}`;
}

async function renderOfficialsList(kind: 'gyoji' | 'yobidashi', ctx: SeoNoscriptContext): Promise<string> {
  const payload = await ctx.fetchJson(`/api/v1/${kind}.json`);
  if (!isOfficialsIndex(payload)) return '';
  const items = payload.officials
    .map((o) => {
      const details = [o.yomi, o.rank, o.affiliation ? `${o.affiliation}部屋` : ''].filter(Boolean).join(' / ');
      return `<li><a href="/${kind}/${o.id}/">${escapeHtml(o.name)}</a>（${escapeHtml(details)}）</li>`;
    })
    .join('');
  return `<p class="seo-noscript-updated">更新: <time>${escapeHtml(payload.retrievedAt)}</time></p><ul>${items}</ul>`;
}

async function loadPastArchive(monthKey: string, ctx: SeoNoscriptContext): Promise<ArchiveDocument | null> {
  const payload = await ctx.fetchJson(archiveJsonPath(monthKey));
  return isArchiveDocument(payload, monthKey) ? payload : null;
}

function formatBanzukeRecord(r: BanzukeRikishi): string {
  if (typeof r.wins !== 'number' || typeof r.losses !== 'number') return '';
  return r.draws && r.draws > 0 ? `${r.wins}勝${r.losses}敗${r.draws}休` : `${r.wins}勝${r.losses}敗`;
}

async function renderBanzukeMonth(monthKey: string, title: string, ctx: SeoNoscriptContext): Promise<string | null> {
  const config = getArchiveRouteConfigByMonthKey(monthKey);
  if (!config) return null;
  let banzuke: BanzukeDocument | null = null;
  if (config.monthKey === CURRENT_BASHO_ID) {
    const payload = await ctx.fetchJson('/api/v1/banzuke.json');
    if (isBanzukeDocument(payload)) banzuke = payload;
  } else {
    const archive = await loadPastArchive(monthKey, ctx);
    if (archive) banzuke = archive.banzuke;
  }
  if (!banzuke) {
    return `<p>${escapeHtml(title)} の番付データを取得できませんでした。</p>`;
  }
  const sections: string[] = [];
  for (const [divisionTitle, groups] of [
    ['幕内', banzuke.makuuchi],
    ['十両', banzuke.juryo],
  ] as const) {
    const rows: string[] = [];
    for (const group of groups) {
      for (const side of [group.east, group.west]) {
        for (const r of side) {
          const record = formatBanzukeRecord(r);
          rows.push(
            `<tr><td>${escapeHtml(group.title)}</td><td>${side === group.east ? '東' : '西'}</td><td><a href="/rikishi/${r.id}/">${escapeHtml(r.name)}</a></td><td>${escapeHtml(r.yomi)}</td><td>${escapeHtml(record)}</td></tr>`,
          );
        }
      }
    }
    sections.push(
      `<section><h2>${escapeHtml(divisionTitle)}</h2><table><thead><tr><th>階級</th><th>東西</th><th>四股名</th><th>読み</th><th>成績</th></tr></thead><tbody>${rows.join('')}</tbody></table></section>`,
    );
  }
  return `${renderUpdated(banzuke.updatedAt)}<p>${escapeHtml(banzuke.year)} ${escapeHtml(banzuke.bashoName)}の番付一覧です。</p>${sections.join('')}`;
}

interface LiveTorikumiDay {
  day: number;
  pathDate: string;
  label: string;
  status?: string;
  data: DayData;
}

async function resolveTorikumiForMonth(monthKey: string, ctx: SeoNoscriptContext): Promise<{
  archive: TorikumiDataSet;
  loadedArchive: ArchiveDocument | null;
} | null> {
  const config = getArchiveRouteConfigByMonthKey(monthKey);
  if (!config) return null;
  if (monthKey === CURRENT_BASHO_ID) {
    const livePayload = await ctx.fetchJson('/api/v1/torikumi.json');
    return {
      archive: isTorikumiDataSet(livePayload) ? livePayload : config.archive,
      loadedArchive: null,
    };
  }
  const loadedArchive = await loadPastArchive(monthKey, ctx);
  return {
    archive: loadedArchive?.torikumi ?? config.archive,
    loadedArchive,
  };
}

async function renderMonthHub(monthKey: string, mode: 'result' | 'schedule', title: string, ctx: SeoNoscriptContext): Promise<string | null> {
  const resolved = await resolveTorikumiForMonth(monthKey, ctx);
  if (!resolved) return null;
  const { archive } = resolved;
  const days = mode === 'result' ? archive.resultDays ?? [] : archive.scheduleDays ?? [];
  if (days.length === 0) {
    return `<p>${escapeHtml(title)} の日別データはまだありません。</p>`;
  }
  const items = days
    .map((day) => {
      const statusLabel = day.status === 'pending' ? '（未更新）' : '';
      return `<li><a href="${escapeHtml(getDayPath(day, mode))}">${escapeHtml(day.label)}（${escapeHtml(day.isoDate)}）${statusLabel}</a></li>`;
    })
    .join('');
  const updated = mode === 'result' ? archive.resultUpdatedAt : archive.scheduleUpdatedAt;
  return `${renderUpdated(updated)}<ul>${items}</ul>`;
}

async function renderDayRoute(dateKey: string, mode: 'result' | 'schedule', title: string, ctx: SeoNoscriptContext): Promise<string | null> {
  const config = getArchiveRouteConfigForDateKey(dateKey);
  if (!config) return null;
  const resolved = await resolveTorikumiForMonth(config.monthKey, ctx);
  if (!resolved) return null;
  const { archive, loadedArchive } = resolved;
  const archiveDays = mode === 'result' ? archive.resultDays ?? [] : archive.scheduleDays ?? [];
  const day = archiveDays.find((entry) => entry.pathDate === dateKey) as LiveTorikumiDay | undefined;
  if (!day) {
    return `<p>${escapeHtml(title)} の取組データはまだありません。</p>`;
  }
  // Day fixtures only carry hiragana shikona, so the kanji names come from the
  // banzuke data: the live JSON for the current basho, the frozen snapshot for
  // archived months.
  let banzukeIndex = loadedArchive ? buildBanzukeRikishiIndex(loadedArchive.banzuke) : new Map();
  if (config.monthKey === CURRENT_BASHO_ID) {
    const payload = await ctx.fetchJson('/api/v1/banzuke.json');
    if (isBanzukeDocument(payload)) banzukeIndex = buildBanzukeRikishiIndex(payload);
  }
  const renderRows = (matches: MatchRow[] | undefined): string => {
    if (!matches || matches.length === 0) return '';
    return matches
      .map((match) => {
        const eastId = extractIdFromProfileUrl(match.eastProfileUrl);
        const westId = extractIdFromProfileUrl(match.westProfileUrl);
        const eastName = resolveRikishiName(eastId, banzukeIndex, match.eastName);
        const westName = resolveRikishiName(westId, banzukeIndex, match.westName);
        const eastDisplay = eastId !== null
          ? `<a href="/rikishi/${eastId}/">${escapeHtml(eastName)}</a>`
          : escapeHtml(eastName);
        const westDisplay = westId !== null
          ? `<a href="/rikishi/${westId}/">${escapeHtml(westName)}</a>`
          : escapeHtml(westName);
        const winnerName =
          mode === 'result' && match.winner === 'east'
            ? eastName
            : mode === 'result' && match.winner === 'west'
              ? westName
              : '';
        const kimarite = mode === 'result' && match.winner ? escapeHtml(match.kimarite) : '';
        const outcomeCell = mode === 'result'
          ? `<td>${winnerName ? `${escapeHtml(winnerName)}（${kimarite}）` : ''}</td>`
          : '';
        return `<tr><td>${match.boutNo}</td><td>${escapeHtml(match.eastRank)} ${eastDisplay}</td><td>${escapeHtml(match.westRank)} ${westDisplay}</td>${outcomeCell}</tr>`;
      })
      .join('');
  };
  const makuuchiRows = renderRows(day.data.makuuchi?.matches);
  const juryoRows = renderRows(day.data.juryo?.matches);
  const sections: string[] = [];
  const resultHeading = mode === 'result' ? '<th>勝者（決まり手）</th>' : '';
  if (makuuchiRows) {
    sections.push(
      `<section><h2>幕内</h2><table><thead><tr><th>番</th><th>東</th><th>西</th>${resultHeading}</tr></thead><tbody>${makuuchiRows}</tbody></table></section>`,
    );
  }
  if (juryoRows) {
    sections.push(
      `<section><h2>十両</h2><table><thead><tr><th>番</th><th>東</th><th>西</th>${resultHeading}</tr></thead><tbody>${juryoRows}</tbody></table></section>`,
    );
  }
  if (sections.length === 0) {
    return `<p>${escapeHtml(title)} の取組はまだ登録されていません。</p>`;
  }
  return sections.join('');
}

interface ProfileForSeo {
  id: number;
  name: string;
  rank?: string;
  yomi?: string;
  birthDate?: string;
  height?: number;
  weight?: number;
  shusshin?: string;
  debut?: string;
  updatedAt?: string;
  careerStats?: { wins?: number; losses?: number; draws?: number };
  realName?: string;
  affiliation?: string;
  birthplace?: string;
  adoptedAt?: string;
  retrievedAt?: string;
  nameHistory?: string[];
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object');
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value : undefined;
}

function asNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function findRikishiFromIndex(payload: unknown, id: number): ProfileForSeo | null {
  if (!isObjectRecord(payload) || !Array.isArray(payload.rikishi)) return null;
  for (const entry of payload.rikishi) {
    if (isObjectRecord(entry) && entry.id === id) {
      const name = asString(entry.name);
      if (name) {
        return {
          id,
          name,
          rank: asString(entry.currentRank),
          yomi: asString(entry.yomi),
        };
      }
    }
  }
  return null;
}

function parseRikishiDetail(payload: unknown, id: number): ProfileForSeo | null {
  if (!isObjectRecord(payload) || payload.id !== id) return null;
  const detail = payload as unknown as RikishiDetail;
  const name = asString(detail.name);
  if (!name) return null;
  const stats = isObjectRecord(detail.careerStats) ? detail.careerStats : undefined;
  return {
    id,
    name,
    rank: asString(detail.currentRank),
    yomi: asString(detail.yomi),
    birthDate: asString(detail.birthDate),
    height: asNumber(detail.height),
    weight: asNumber(detail.weight),
    shusshin: asString(detail.shusshin),
    debut: asString(detail.debut),
    updatedAt: asString(detail.updatedAt),
    careerStats: stats
      ? {
          wins: asNumber(stats.wins),
          losses: asNumber(stats.losses),
          draws: asNumber(stats.draws),
        }
      : undefined,
  };
}

function findOfficialFromIndex(payload: unknown, id: number): ProfileForSeo | null {
  if (!isObjectRecord(payload) || !Array.isArray(payload.officials)) return null;
  for (const entry of payload.officials) {
    if (isObjectRecord(entry) && entry.id === id) {
      const name = asString(entry.name);
      if (name) {
        return {
          id,
          name,
          rank: asString(entry.rank),
          yomi: asString(entry.yomi),
          realName: asString(entry.realName),
          affiliation: asString(entry.affiliation),
        };
      }
    }
  }
  return null;
}

function parseOfficialDetail(payload: unknown, id: number): ProfileForSeo | null {
  if (!isObjectRecord(payload) || payload.id !== id) return null;
  const detail = payload as unknown as OfficialDetail;
  const name = asString(detail.name);
  if (!name) return null;
  const nameHistory = Array.isArray(detail.nameHistory)
    ? detail.nameHistory.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    : undefined;
  return {
    id,
    name,
    rank: asString(detail.rank),
    yomi: asString(detail.yomi),
    realName: asString(detail.realName),
    affiliation: asString(detail.affiliation),
    birthDate: asString(detail.birthDate),
    birthplace: asString(detail.birthplace),
    adoptedAt: asString(detail.adoptedAt),
    retrievedAt: asString(detail.retrievedAt),
    nameHistory,
  };
}

function formatCareerStats(stats: ProfileForSeo['careerStats']): string | undefined {
  if (!stats || typeof stats.wins !== 'number' || typeof stats.losses !== 'number') return undefined;
  const draws = typeof stats.draws === 'number' && stats.draws > 0 ? ` ${stats.draws}休` : '';
  return `${stats.wins}勝 ${stats.losses}敗${draws}`;
}

function renderRikishiProfile(title: string, profile: ProfileForSeo): string {
  const fields = renderDefinitionList([
    ['四股名', profile.name],
    ['読み', profile.yomi],
    ['現在の番付', profile.rank],
    ['生年月日', profile.birthDate],
    ['身長', profile.height && profile.height > 0 ? `${profile.height}cm` : undefined],
    ['体重', profile.weight && profile.weight > 0 ? `${profile.weight}kg` : undefined],
    ['出身地', profile.shusshin],
    ['初土俵', profile.debut],
    ['通算成績', formatCareerStats(profile.careerStats)],
  ]);
  const updated = renderUpdated(profile.updatedAt);
  const links = `<nav><ul><li><a href="/rikishi/">力士一覧</a></li><li><a href="/compare/?ids=${profile.id}">他の力士と比較</a></li></ul></nav>`;
  return `<article><h1>${escapeHtml(profile.name)} | 力士プロフィール | o-sumo</h1><p>${escapeHtml(title)}</p>${updated}${fields}${links}</article>`;
}

function renderOfficialProfile(
  title: string,
  profile: ProfileForSeo,
  kind: 'gyoji' | 'yobidashi',
  kindLabel: '行司' | '呼出',
): string {
  const fields = renderDefinitionList([
    ['名前', profile.name],
    ['読み', profile.yomi],
    ['階級', profile.rank],
    ['本名', profile.realName],
    ['所属部屋', profile.affiliation],
    ['生年月日', profile.birthDate],
    ['出身地', profile.birthplace],
    ['採用年月', profile.adoptedAt],
    ['改名歴', profile.nameHistory?.length ? profile.nameHistory.join(' → ') : undefined],
  ]);
  const updated = profile.retrievedAt ? `<p>更新: <time>${escapeHtml(profile.retrievedAt)}</time></p>` : '';
  const listLabel = kind === 'gyoji' ? '行司名鑑' : '呼出名鑑';
  const links = `<nav><ul><li><a href="/${kind}/">${listLabel}</a></li></ul></nav>`;
  return `<article><h1>${escapeHtml(profile.name)} | ${escapeHtml(kindLabel)}プロフィール | o-sumo</h1><p>${escapeHtml(title)}</p>${updated}${fields}${links}</article>`;
}

function renderHome(title: string): string {
  const current = getArchiveRouteConfigForPathname('/');
  const items = [
    `<li><a href="${escapeHtml(current.banzukePath)}">番付</a></li>`,
    `<li><a href="${escapeHtml(current.schedulePath)}">取組予定</a></li>`,
    `<li><a href="${escapeHtml(current.resultPath)}">取組・星取表</a></li>`,
    `<li><a href="/archives/">場所別アーカイブ</a></li>`,
    `<li><a href="/rikishi/">力士一覧</a></li>`,
    `<li><a href="/gyoji/">行司名鑑</a></li>`,
    `<li><a href="/yobidashi/">呼出名鑑</a></li>`,
    `<li><a href="/kimarite/">決まり手一覧</a></li>`,
    `<li><a href="/compare/">力士比較</a></li>`,
    `<li><a href="/analytics/">大相撲データ分析</a></li>`,
    `<li><a href="/about/">当サイトについて</a></li>`,
  ];
  return `<h1>${escapeHtml(title)}</h1><p>o-sumo は大相撲の番付・星取表・取組スケジュール・場所結果を網羅したアーカイブです。</p><ul>${items.join('')}</ul>`;
}

function renderCompare(title: string): string {
  return `<h1>${escapeHtml(title)}</h1><p>幕内・十両力士の対戦成績（合口）、身長・体重などの体格、得意決まり手、通算成績を比較できます。</p><ul><li><a href="/rikishi/">力士一覧</a></li><li><a href="/analytics/">大相撲データ分析</a></li></ul>`;
}

function renderAnalytics(title: string): string {
  return `<h1>${escapeHtml(title)}</h1><p>大相撲の取組結果、力士、決まり手傾向を場所別に集計・可視化するデータ分析ページです。</p><ul><li><a href="/archives/">場所別アーカイブ</a></li><li><a href="/rikishi/">力士一覧</a></li><li><a href="/kimarite/">決まり手一覧</a></li></ul>`;
}

function renderAbout(title: string): string {
  return `<h1>${escapeHtml(title)}</h1><p>o-sumo（オオ相撲）は大相撲の番付表、取組結果、星取表、力士・行司・呼出名鑑、決まり手、データ分析を閲覧できる非公式ファンサイトです。</p><p>掲載データは公益財団法人日本相撲協会の公式発表情報を参考に集約しています。公益財団法人日本相撲協会とは一切関係ありません。</p><ul><li><a href="/privacy/">プライバシーポリシー</a></li><li><a href="/terms/">利用規約</a></li></ul>`;
}

function renderPrivacy(title: string): string {
  return `<h1>${escapeHtml(title)}</h1><p>o-sumo ウェブサイトおよび MCP サーバーで扱う情報、任意の Google ログインによる「マイ力士」同期、Cookie、保存データの削除方法について説明します。</p><p>MCP サーバーは読み取り専用でアカウント不要です。ウェブサイトでは選択した力士 ID や表示設定をブラウザーに保存する場合があります。</p>`;
}

function renderTerms(title: string): string {
  return `<h1>${escapeHtml(title)}</h1><p>o-sumo ウェブサイトおよび MCP サーバーの利用条件を定めています。本サービスは大相撲に関する公開情報の検索・閲覧を提供し、日本相撲協会の公式サービスではありません。</p>`;
}

export async function buildSeoBodyInnerHtml(
  pathname: string,
  title: string,
  ctx: SeoNoscriptContext,
): Promise<string | null> {
  // /my-rikishi/ is noindex and explicitly excluded from crawlable body text.
  if (pathname === '/my-rikishi/') {
    return null;
  }

  // Home: crawlable links to the current basho hubs (resolved, not hardcoded).
  if (pathname === '/' || pathname === '') {
    return renderHome(title);
  }

  // /kimarite/
  if (pathname === '/kimarite/') {
    return `<h1>${escapeHtml(title)}</h1>${renderKimariteList()}`;
  }

  // /archives/
  if (pathname === '/archives/') {
    return `<h1>${escapeHtml(title)}</h1>${renderArchives()}`;
  }

  if (pathname === '/compare/') {
    return renderCompare(title);
  }

  if (pathname === '/analytics/') {
    return renderAnalytics(title);
  }

  if (pathname === '/about/') {
    return renderAbout(title);
  }

  if (pathname === '/privacy/') {
    return renderPrivacy(title);
  }

  if (pathname === '/terms/') {
    return renderTerms(title);
  }

  // /rikishi/
  if (pathname === '/rikishi/') {
    const body = await renderRikishiList(ctx);
    return `<h1>${escapeHtml(title)}</h1>${body}`;
  }

  // /gyoji/, /yobidashi/
  const officialsMatch = pathname.match(/^\/(gyoji|yobidashi)\/$/);
  if (officialsMatch) {
    const kind = officialsMatch[1] as 'gyoji' | 'yobidashi';
    const body = await renderOfficialsList(kind, ctx);
    return `<h1>${escapeHtml(title)}</h1>${body}`;
  }

  // /{YYYYMM}-banzuke/
  const banzukeMatch = pathname.match(/^\/(\d{4})(\d{2})-banzuke\/$/);
  if (banzukeMatch) {
    const monthKey = `${banzukeMatch[1]}${banzukeMatch[2]}`;
    const body = await renderBanzukeMonth(monthKey, title, ctx);
    if (!body) return null;
    return `<h1>${escapeHtml(title)}</h1>${body}`;
  }

  // /{YYYYMM}-yotei/ or /{YYYYMM}-torikumi/
  const hubMatch = pathname.match(/^\/(\d{4})(\d{2})-(torikumi|yotei)\/$/);
  if (hubMatch) {
    const monthKey = `${hubMatch[1]}${hubMatch[2]}`;
    const mode = hubMatch[3] === 'torikumi' ? 'result' : 'schedule';
    const body = await renderMonthHub(monthKey, mode, title, ctx);
    if (!body) return null;
    return `<h1>${escapeHtml(title)}</h1>${body}`;
  }

  // /{YYYYMMDD}-yotei/ or /{YYYYMMDD}-torikumi/
  const dayMatch = pathname.match(/^\/(\d{4})(\d{2})(\d{2})-(torikumi|yotei)\/$/);
  if (dayMatch) {
    const dateKey = `${dayMatch[1]}${dayMatch[2]}${dayMatch[3]}`;
    const mode = dayMatch[4] === 'torikumi' ? 'result' : 'schedule';
    const body = await renderDayRoute(dateKey, mode, title, ctx);
    if (!body) return null;
    return `<h1>${escapeHtml(title)}</h1>${body}`;
  }

  // Profile pages: prefer individual detail JSON for complete bio/stats, falling
  // back to the summary collection index when only the index payload is provided.
  const rikishiMatch = pathname.match(/^\/rikishi\/([1-9]\d*)\/$/);
  if (rikishiMatch) {
    const id = Number(rikishiMatch[1]);
    const detailPayload = await ctx.fetchJson(`/api/v1/rikishi/${id}.json`);
    const detail = parseRikishiDetail(detailPayload, id);
    if (detail) {
      return renderRikishiProfile(title, detail);
    }
    const indexPayload = await ctx.fetchJson('/api/v1/rikishi.json');
    const summary = findRikishiFromIndex(indexPayload, id);
    if (!summary) return null;
    return renderRikishiProfile(title, summary);
  }

  const officialProfileMatch = pathname.match(/^\/(gyoji|yobidashi)\/([1-9]\d*)\/$/);
  if (officialProfileMatch) {
    const kind = officialProfileMatch[1] as 'gyoji' | 'yobidashi';
    const id = Number(officialProfileMatch[2]);
    const label = kind === 'gyoji' ? '行司' : '呼出';
    const detailPayload = await ctx.fetchJson(`/api/v1/${kind}/${id}.json`);
    const detail = parseOfficialDetail(detailPayload, id);
    if (detail) {
      return renderOfficialProfile(title, detail, kind, label);
    }
    const indexPayload = await ctx.fetchJson(`/api/v1/${kind}.json`);
    const summary = findOfficialFromIndex(indexPayload, id);
    if (!summary) return null;
    return renderOfficialProfile(title, summary, kind, label);
  }

  return null;
}

export async function buildSeoNoscriptHtml(
  pathname: string,
  title: string,
  ctx: SeoNoscriptContext,
): Promise<string | null> {
  const inner = await buildSeoBodyInnerHtml(pathname, title, ctx);
  return inner ? wrapNoscript(inner) : null;
}

export async function buildSeoStaticContainerHtml(
  pathname: string,
  title: string,
  ctx: SeoNoscriptContext,
): Promise<string | null> {
  const inner = await buildSeoBodyInnerHtml(pathname, title, ctx);
  return inner ? wrapStaticContainer(inner) : null;
}
