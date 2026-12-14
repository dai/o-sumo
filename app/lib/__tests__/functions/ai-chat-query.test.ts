import { describe, expect, it } from 'vitest';
import { prepareArchiveQuery } from '../../../../functions/lib/ai-chat-query';

describe('prepareArchiveQuery', () => {
  it('matches word boundaries and recognizes current published ring names with macrons', () => {
    const result = prepareArchiveQuery('Where are \u014cnosato and Hōshōryū from?');
    expect(result.query).toBe('大の里 豊昇龍 Where are \u014cnosato and Hōshōryū from?');
    expect(result.matches.map(({ ja }) => ja)).toEqual(['大の里', '豊昇龍']);
  });

  it('does not append substrings, unknown names or an already-present Japanese name', () => {
    expect(prepareArchiveQuery('NotOnosato')).toEqual({ query: 'NotOnosato', matches: [] });
    expect(prepareArchiveQuery('大の里 (Onosato)')).toMatchObject({ query: '大の里 (Onosato)' });
  });

  it('respects the character cap including the added names', () => {
    const question = 'Onosato ' + '𠮷'.repeat(510);
    expect(Array.from(prepareArchiveQuery(question).query)).toHaveLength(500);
    expect(prepareArchiveQuery('𠮷'.repeat(500) + ' Onosato').matches).toEqual([]);
  });
});
