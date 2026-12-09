import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AI_SEARCH_API_URL } from '../lib/ai-search'
import { readThemeFromDataset, type Theme } from '../lib/theme'
import type { SearchModalSnippet } from '@cloudflare/ai-search-snippet/search'
import './site-search.css'



/** Load state of the lazily imported `<search-modal-snippet>` module. */
type SnippetStatus = 'loading' | 'ready' | 'failed'

export default function SiteSearch() {
  const { t } = useTranslation('common')
  const modalRef = useRef<SearchModalSnippet>(null)
  const [theme, setTheme] = useState<Theme>(() => readThemeFromDataset() ?? 'light')
  const [status, setStatus] = useState<SnippetStatus>('loading')
  const ready = status === 'ready'

  useEffect(() => {
    let cancelled = false
    import('@cloudflare/ai-search-snippet/search').then(() => {
      if (!cancelled) setStatus('ready')
    }).catch(() => {
      // Say so instead of leaving the button silently disabled forever.
      if (!cancelled) setStatus('failed')
    })
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    const observer = new MutationObserver(() => setTheme(readThemeFromDataset() ?? 'light'))
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => observer.disconnect()
  }, [])

  const translations = useMemo(() => ({
    placeholder: t('global.siteSearch.placeholder'),
    searchResultsAriaLabel: t('global.siteSearch.resultsAriaLabel'),
    modalEmptyStateDescription: t('global.siteSearch.emptyDescription'),
    modalNoResultsTitle: t('global.siteSearch.noResultsTitle'),
    modalNoResultsDescription: t('global.siteSearch.noResultsDescription'),
    modalResultsCount: t('global.siteSearch.resultsCount'),
    modalResultsCountPlural: t('global.siteSearch.resultsCountPlural'),
    modalResultsCountZero: t('global.siteSearch.resultsCountZero'),
    navigateHint: t('global.siteSearch.navigateHint'),
    selectHint: t('global.siteSearch.selectHint'),
    closeHint: t('global.siteSearch.closeHint'),
    loadingAriaLabel: t('global.siteSearch.loading'),
    errorPrefix: t('global.siteSearch.errorPrefix'),
  }), [t])

  // React 19 would stringify an object prop; assign the setter directly.
  useEffect(() => {
    if (ready && modalRef.current) modalRef.current.translations = translations
  }, [ready, translations])

  // A failed import keeps the button disabled, so its accessible name has to
  // match the visible label instead of promising a dialog that cannot open.
  const buttonLabel = status === 'failed'
    ? t('global.siteSearch.loadFailed')
    : t('global.siteSearch.buttonLabel')

  return (
    <>
      <button
        type="button"
        className="site-search-button"
        aria-label={status === 'failed' ? buttonLabel : t('global.siteSearch.open')}
        aria-haspopup="dialog"
        disabled={!ready}
        onClick={() => modalRef.current?.open()}
      >
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
          <circle cx="10" cy="10" r="6.5" />
          <path d="M15 15l6 6" />
        </svg>
        <span className="site-search-button__label">{buttonLabel}</span>
      </button>
      {ready ? (
        <search-modal-snippet
          ref={modalRef}
          api-url={AI_SEARCH_API_URL}
          theme={theme}
          max-results={8}
          hide-thumbnails="true"
          // Stops the snippet from posting search terms and clicks to /stats.
          disable-analytics="true"
          // The snippet deep-merges `request-options.body` into its default
          // body, so `metadata_only` stays true while retrieval becomes hybrid.
          request-options='{"body":{"ai_search_options":{"retrieval":{"retrieval_type":"hybrid"}}}}'
        />
      ) : null}
    </>
  )
}
