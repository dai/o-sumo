import { describe, expect, it } from 'vitest';
import { getBashoResults } from './basho-results';

describe('basho-results', () => {
  it('returns announced results for September 2026 basho', () => {
    const results = getBashoResults('202609');
    expect(results).not.toBeNull();
    expect(results?.status).toBe('announced');
    expect(results?.bashoName).toBe('令和八年九月場所');
    const makuuchiYusho = results?.winners.find((w) => w.category === 'makuuchiYusho');
    expect(makuuchiYusho?.rikishi).toBe('大の里');
    const juryoYusho = results?.winners.find((w) => w.category === 'juryoYusho');
    expect(juryoYusho?.rikishi).toBe('北の若');
  });

  it('returns announced results for July 2026 basho with championship and sansho', () => {
    const results = getBashoResults('202607');
    expect(results).not.toBeNull();
    expect(results?.status).toBe('announced');
    expect(results?.winners.length).toBeGreaterThan(0);
    const makuuchiYusho = results?.winners.find((w) => w.category === 'makuuchiYusho');
    expect(makuuchiYusho?.rikishi).toBe('安青錦');
  });

  it('returns announced results for November 2026 basho', () => {
    const results = getBashoResults('202611');
    expect(results?.status).toBe('announced');
    expect(results?.winners.find((w) => w.category === 'makuuchiYusho')).toMatchObject({
      rikishi: '大の里',
      record: '13勝2敗',
      note: '優勝決定戦',
    });
    expect(results?.winners.find((w) => w.category === 'juryoYusho')).toMatchObject({
      rikishi: '若隆景',
      record: '14勝1敗',
    });
  });

  it('returns null for unknown basho id', () => {
    expect(getBashoResults('199999')).toBeNull();
  });
});
