import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { I18nextProvider } from 'react-i18next'
import { i18n } from '../lib/i18n'
import { AI_SEARCH_API_URL } from '../lib/ai-search'
import SiteSearch from './SiteSearch'

describe('SiteSearch', () => {
  it('renders the modal snippet pointing at the site-search endpoint', async () => {
    const { container } = render(<I18nextProvider i18n={i18n}><SiteSearch /></I18nextProvider>)
    await waitFor(() => expect(container.querySelector('search-modal-snippet')).not.toBeNull())
    expect(container.querySelector('search-modal-snippet')?.getAttribute('api-url')).toBe(AI_SEARCH_API_URL)
    expect(screen.getByRole('button')).toBeEnabled()
  })

  it('points AI_SEARCH_API_URL at the rebuilt instance and allows it in CSP connect-src', () => {
    expect(AI_SEARCH_API_URL).toBe('https://8a166360-977c-4187-adb5-617146005775.search.ai.cloudflare.com/')

    const headers = readFileSync(resolve(process.cwd(), 'public/_headers'), 'utf8')
    const cspLine = headers
      .split(/\r?\n/)
      .find((line) => line.includes('Content-Security-Policy-Report-Only:'))
    expect(cspLine).toBeDefined()
    const connectSrc = cspLine!
      .split(';')
      .find((directive) => directive.trim().startsWith('connect-src '))
    const aiSearchOrigins = (connectSrc ?? '')
      .trim()
      .split(/\s+/)
      .filter((token) => token.includes('search.ai.cloudflare.com'))
    expect(aiSearchOrigins).toEqual([new URL(AI_SEARCH_API_URL).origin])
  })
})
