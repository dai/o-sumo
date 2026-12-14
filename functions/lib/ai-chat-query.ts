import { toRomaji } from '../../app/lib/romaji';
import directory from '../../public/api/v1/rikishi.json';

const MAX_QUERY_CHARACTERS = 500;
const MAX_RIKISHI_ALIASES = 3;
const folded = (name: string) => name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();

type RingName = { en: string; ja: string };

function buildRingNameLookup() {
  const aliases = new Map<string, RingName | null>();
  for (const { name, yomi } of directory.rikishi) {
    if (!name || !yomi) continue;
    const en = toRomaji(yomi.normalize('NFKC'));
    const key = folded(en);
    if (!/^[a-z]{4,}$/.test(key)) continue;
    if (!aliases.has(key)) aliases.set(key, { en, ja: name });
    else if (aliases.get(key)?.ja !== name) aliases.set(key, null);
  }
  return aliases;
}

const ringNameLookup = buildRingNameLookup();

export function prepareArchiveQuery(question: string): { query: string; matches: RingName[] } {
  // Examine only the same latest-question prefix that retrieval can receive.
  const prefix = Array.from(question).slice(0, MAX_QUERY_CHARACTERS).join('');
  const matches: RingName[] = [];
  for (const word of prefix.match(/[\p{Script=Latin}\p{M}]+/gu) ?? []) {
    const name = ringNameLookup.get(folded(word));
    if (name && !matches.some(({ ja }) => ja === name.ja)) matches.push(name);
    if (matches.length === MAX_RIKISHI_ALIASES) break;
  }
  const additions = matches.filter(({ ja }) => !prefix.includes(ja)).map(({ ja }) => ja);
  const query = additions.length ? additions.join(' ') + ' ' + prefix : prefix;
  return { query: Array.from(query).slice(0, MAX_QUERY_CHARACTERS).join(''), matches };
}

export function archiveNoResultsMessage(question: string): string {
  // A Latin-language question can contain a Japanese ring name.
  const kana = question.match(/[\p{Script=Hiragana}\p{Script=Katakana}]/gu)?.length ?? 0;
  const words = question.match(/\p{Script=Latin}{2,}/gu)?.length ?? 0;
  const japanese = kana > 0 && kana >= words || (words === 0 && /\p{Script=Han}/u.test(question));
  return japanese
    ? 'アーカイブで情報が見つかりませんでした。力士名や場所の年月を変えて、もう一度お試しください。'
    : 'I couldn’t find this in the archive. Try a wrestler’s ring name or a tournament month and year.';
}
