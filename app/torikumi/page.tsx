import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import SortToggle from '../components/SortToggle';
import { type SortOrder, sortArchiveDays } from '../lib/sorting';
import { type TorikumiDataSet } from '../lib/torikumi-data';
import {
  getArchiveRouteConfigForPathname,
  getDayPath,
  type TorikumiPageMode,
} from '../lib/torikumi-routes';
import { ArchivePending, useArchiveDocument } from '../lib/use-archive-document';
import HomeLink from '../components/HomeLink';
import { getBashoStatus } from '../lib/basho-status';
import AbsenteesNotice, { type AbsenteeEntry } from '../components/AbsenteesNotice';
import PageBreadcrumb from '../components/PageBreadcrumb';
import './page.css';
import { formatDayHead } from '../lib/relative-date';
import { formatUpdatedAt } from '../lib/updated-at';
import { formatBashoTitle } from '../lib/basho-meta';

function useArchive() {
  const location = useLocation();
  const config = getArchiveRouteConfigForPathname(location.pathname);
  const archiveState = useArchiveDocument(config.monthKey);
  return {
    archive: archiveState.document?.torikumi ?? config.archive,
    archiveState,
    resultPath: config.resultPath,
    schedulePath: config.schedulePath,
    banzukePath: config.banzukePath,
  };
}

export function findLatestAbsentees(archive: TorikumiDataSet): AbsenteeEntry[] {
  const publishedDays = [...(archive.resultDays ?? []), ...(archive.scheduleDays ?? [])]
    .filter((day) => day.status === 'published')
    .sort((a, b) => b.day - a.day);
  const latestDay = publishedDays[0]?.day;
  if (latestDay === undefined) return [];

  const entries = publishedDays
    .filter((day) => day.day === latestDay)
    .flatMap((day) => [...(day.data.makuuchi.absentees ?? []), ...(day.data.juryo.absentees ?? [])]);
  const seen = new Set<number>();
  return entries
    .filter((entry) => {
      if (seen.has(entry.id)) return false;
      seen.add(entry.id);
      return true;
    });
}

export default function TorikumiHubPage({ mode }: { mode: TorikumiPageMode }) {
  const [sortOrder, setSortOrder] = React.useState<SortOrder>('asc');
  const { t, i18n } = useTranslation('common');
  const { archive, archiveState, resultPath, schedulePath, banzukePath } = useArchive();
  if (archiveState.loading || archiveState.error || !archiveState.document) {
    return <ArchivePending error={archiveState.error} onRetry={archiveState.reload} />;
  }
  const sourceDays = mode === 'result' ? archive.resultDays : archive.scheduleDays;
  const days = sortArchiveDays(sourceDays ?? [], sortOrder);
  const absentees = mode === 'schedule' ? findLatestAbsentees(archive) : [];
  const bashoTitle = formatBashoTitle({ year: archive.year, bashoName: archive.bashoName }, i18n.language);

  const modeLabel = mode === 'result'
    ? t('torikumi.hub.resultListTitle')
    : t('torikumi.hub.scheduleListTitle');
  const updatedAt = mode === 'result' ? archive.resultUpdatedAt : archive.scheduleUpdatedAt;
  const navModeLabel = mode === 'result'
    ? t('torikumi.hub.navResult')
    : t('torikumi.hub.navSchedule');
  const bashoStatus = getBashoStatus(archive);

  return (
    <div className="torikumi-page">
      <header className="torikumi-header">
        <div className="site-header-top-row">
          <nav className="site-header-nav" aria-label={t('global.siteNavigation')}>
            <HomeLink placement="header" />
          </nav>
          <h1 className="site-header-title">{bashoTitle} {modeLabel}</h1>
        </div>
        {absentees.length > 0 ? (
          <div className="site-header-desc-row">
            <AbsenteesNotice entries={absentees} />
          </div>
        ) : null}
        <div className="site-header-meta-row">
          {mode === 'schedule' ? (
            <div className="torikumi-update-meta" role="status">
              <p>{t('torikumi.hub.lastUpdated', { date: formatUpdatedAt(updatedAt, i18n.language) })}</p>
              <p className="torikumi-update-meta__source">{t('torikumi.hub.scheduleSource')}</p>
            </div>
          ) : (
            <p>{t('torikumi.hub.updateDate', { date: formatUpdatedAt(updatedAt, i18n.language) })}</p>
          )}
        </div>
      </header>

      <main className="torikumi-main">
        <PageBreadcrumb
          ariaLabel={t('rikishi.breadcrumbLabel')}
          items={[
            { label: t('global.homeLink'), href: '/' },
            { label: t('torikumi.hub.crumb'), href: '/archives/' },
            { label: bashoTitle },
          ]}
        />
        <section className="day-summary-card">
          <div>
            <h2>{t('torikumi.hub.dayArchiveHeading', { mode: modeLabel })}</h2>
            <p>
              {mode === 'result'
                ? t('torikumi.hub.resultArchiveDescription')
                : bashoStatus.kind === 'final'
                  ? t('torikumi.hub.scheduleFinalDescription')
                  : t('torikumi.hub.scheduleArchiveDescription')}
            </p>
          </div>
          <nav className="archive-nav" aria-label={t('a11y.listPrimaryLinks', { mode: modeLabel })}>
            <Link
              to={mode === 'result' ? schedulePath : resultPath}
              className="archive-link"
            >
              {navModeLabel}
            </Link>
            <Link to={banzukePath} className="archive-link">{t('torikumi.hub.navBanzuke')}</Link>
          </nav>
        </section>

        <section className="sort-toolbar-section">
          <SortToggle
            value={sortOrder}
            onChange={setSortOrder}
            label={t('torikumi.hub.sortLabel', { mode: modeLabel })}
          />
        </section>

        <section className="archive-grid-section">
          <div className="archive-grid">
            {days.map((day) => (
              <Link
                key={`${mode}-${day.pathDate}`}
                to={getDayPath(day, mode)}
                className={`archive-card${day.status === 'pending' ? ' pending' : ''}`}
              >
                <div className="archive-card-date">{day.pathDate}</div>
                <h3>{day.label}</h3>
                <p>{formatDayHead(day.dayHead, i18n.language)}</p>
                <p className={`archive-status${day.status === 'pending' ? ' pending' : ''}`}>
                  {day.statusMessage ?? t('torikumi.hub.statusPublished')}
                </p>
              </Link>
            ))}
          </div>
        </section>
      </main>

      <footer className="torikumi-footer">
        <nav aria-label={t('a11y.listFooterLinks', { mode: modeLabel })}>
          <HomeLink placement="footer" />
          <span> | </span>
          <Link to={banzukePath}>{t('torikumi.hub.footerBanzuke')}</Link>
          <span> | </span>
          <a href="https://x.com/daisuke" target="_blank" rel="noopener noreferrer">{t('torikumi.hub.footerDaisuke')}</a>
          <span> | </span>
          <a href="https://github.com/dai/o-sumo" target="_blank" rel="noopener noreferrer">{t('torikumi.hub.footerGithub')}</a>
        </nav>
      </footer>
    </div>
  );
}
