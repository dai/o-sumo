import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { i18n } from '../lib/i18n';
import SortToggle from './SortToggle';

beforeEach(async () => {
  await i18n.changeLanguage('ja');
});

afterEach(async () => {
  await i18n.changeLanguage('ja');
});

describe('SortToggle', () => {
  it('labels the button group in Japanese', () => {
    render(<SortToggle value="asc" onChange={vi.fn()} />);

    expect(screen.getByRole('group', { name: '並び順の切り替え' })).toBeInTheDocument();
  });

  it('labels the button group in English when the language is English', async () => {
    await i18n.changeLanguage('en');
    render(<SortToggle value="asc" onChange={vi.fn()} />);

    expect(screen.getByRole('group', { name: 'Toggle Sort' })).toBeInTheDocument();
  });

  it('labels the button group in English with a custom label', async () => {
    await i18n.changeLanguage('en');
    render(<SortToggle value="asc" onChange={vi.fn()} label="Banzuke order" />);

    expect(screen.getByRole('group', { name: 'Toggle Banzuke order' })).toBeInTheDocument();
  });
});
