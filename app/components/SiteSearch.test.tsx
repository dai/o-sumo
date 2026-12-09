import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { I18nextProvider } from 'react-i18next'
import type { SearchModalSnippet } from '@cloudflare/ai-search-snippet/search'
import { i18n } from '../lib/i18n'
import { AI_SEARCH_API_URL } from '../lib/ai-search'
import SiteSearch from './SiteSearch'

function readConnectSrcTokens(): string[] {
  const headers = readFileSync(resolve(process.cwd(), 'public/_headers'), 'utf8')
  const cspLine = headers
    .split(/\r?\n/)
    .find((line) => line.includes('Content-Security-Policy-Report-Only:'))
  expect(cspLine).toBeDefined()
  const connectSrc = cspLine!
    .split(';')
    .find((directive) => directive.trim().startsWith('connect-src '))
  return (connectSrc ?? '')
    .trim()
    .split(/\s+/)
}

describe('SiteSearch', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('renders the modal snippet pointing at the site-search endpoint', async () => {
    const { container } = render(<I18nextProvider i18n={i18n}><SiteSearch /></I18nextProvider>)
    await waitFor(() => expect(container.querySelector('search-modal-snippet')).not.toBeNull())
    expect(container.querySelector('search-modal-snippet')?.getAttribute('api-url')).toBe(AI_SEARCH_API_URL)
    expect(screen.getByRole('button')).toBeEnabled()
  })

  it('points AI_SEARCH_API_URL at ask.osada.us and allows only that origin in CSP connect-src', () => {
    expect(AI_SEARCH_API_URL).toBe('https://ask.osada.us/')

    const connectSrcTokens = readConnectSrcTokens()
    expect(connectSrcTokens).toContain(new URL(AI_SEARCH_API_URL).origin)
    expect(connectSrcTokens.filter((token) => token.includes('search.ai.cloudflare.com'))).toEqual([])
  })

  it('disables snippet analytics and requests hybrid retrieval', async () => {
    const { container } = render(<I18nextProvider i18n={i18n}><SiteSearch /></I18nextProvider>)
    await waitFor(() => expect(container.querySelector('search-modal-snippet')).not.toBeNull())

    const snippet = container.querySelector('search-modal-snippet')
    expect(snippet?.getAttribute('disable-analytics')).toBe('true')

    const requestOptions = snippet?.getAttribute('request-options')
    expect(requestOptions).not.toBeNull()
    expect(JSON.parse(requestOptions!)).toEqual({
      body: { ai_search_options: { retrieval: { retrieval_type: 'hybrid' } } },
    })
  })

  it('keeps metadata_only retrieval, adds hybrid retrieval, and never posts to /stats', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      void input
      void init
      return new Response(JSON.stringify({ success: true, result: { chunks: [] } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    })
    vi.stubGlobal('fetch', fetchMock)

    const { container, unmount } = render(<I18nextProvider i18n={i18n}><SiteSearch /></I18nextProvider>)
    await waitFor(() => expect(container.querySelector('search-modal-snippet')).not.toBeNull())

    const snippet = container.querySelector('search-modal-snippet') as SearchModalSnippet
    await act(async () => {
      await snippet.search('尊富士')
    })

    // A late i18n event can re-assign `translations`, and the snippet then
    // re-runs the query (its `rerender()` refetches while the input is filled),
    // so assert on every outgoing search request instead of a fixed call count.
    const searchCalls = fetchMock.mock.calls.filter(([calledUrl]) => String(calledUrl).endsWith('/search'))
    expect(searchCalls.length).toBeGreaterThanOrEqual(1)
    for (const [url, init] of searchCalls) {
      expect(String(url)).toBe('https://ask.osada.us/search')
      const body = JSON.parse(String(init?.body)) as {
        ai_search_options: { retrieval: Record<string, unknown> }
      }
      expect(body.ai_search_options.retrieval).toMatchObject({
        metadata_only: true,
        retrieval_type: 'hybrid',
      })
    }

    // Unmounting flushes the snippet analytics buffer when it is enabled.
    unmount()
    const requestedUrls = fetchMock.mock.calls.map(([calledUrl]) => String(calledUrl))
    expect(requestedUrls.filter((requestedUrl) => requestedUrl.includes('/stats'))).toEqual([])
  })

  it('disables the button with a localized message when the snippet import fails', async () => {
    vi.resetModules()
    vi.doMock('@cloudflare/ai-search-snippet/search', () => {
      throw new Error('snippet unavailable')
    })

    try {
      const { default: SiteSearchWithFailingImport } = await import('./SiteSearch')
      const { container } = render(
        <I18nextProvider i18n={i18n}><SiteSearchWithFailingImport /></I18nextProvider>,
      )

      const button = screen.getByRole('button')
      await waitFor(() => expect(button).toHaveTextContent('検索を利用できません'))
      expect(button).toBeDisabled()
      expect(button).toHaveAccessibleName('検索を利用できません')
      expect(container.querySelector('search-modal-snippet')).toBeNull()

      await act(async () => {
        await i18n.changeLanguage('en')
      })
      expect(button).toHaveTextContent('Search is unavailable')
      expect(button).toHaveAccessibleName('Search is unavailable')
    } finally {
      await act(async () => {
        await i18n.changeLanguage('ja')
      })
      vi.doUnmock('@cloudflare/ai-search-snippet/search')
      vi.resetModules()
    }
  })
})
