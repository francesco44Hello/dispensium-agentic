import { itemKey } from './categorize';

const MIN_LETTERS = 2;
const MAX_SUGGESTIONS = 4;

// `key` is the name as compared (lowercase, no accents); `own` marks names this household has used.
type Entry = { name: string; key: string; own: boolean };
export type SuggestionIndex = readonly Entry[];

const capitalised = (name: string) => name.charAt(0).toUpperCase() + name.slice(1);

// Prepared once per list change, so each letter typed only compares strings already in memory: no request, no delay.
// The household's names come first, so their spelling wins over the built-in one.
export function buildSuggestionIndex(ownNames: readonly string[], knownNames: readonly string[]): SuggestionIndex {
  const byKey = new Map<string, Entry>();
  const add = (names: readonly string[], own: boolean) => {
    for (const name of names) {
      const key = itemKey(name);
      if (key && !byKey.has(key)) byKey.set(key, { name: capitalised(name.trim()), key, own });
    }
  };
  add(ownNames, true);
  add(knownNames, false);
  return [...byKey.values()];
}

// Names with a word starting with the text. Order: the household's own names, then names that start with the text,
// then the shortest. `alreadyListed` names are left out.
export function suggestItems(text: string, index: SuggestionIndex, alreadyListed: readonly string[] = []): string[] {
  const typed = itemKey(text);
  if (typed.length < MIN_LETTERS) return [];
  const skip = new Set([typed, ...alreadyListed.map(itemKey)]);
  return index
    .filter(({ key }) => !skip.has(key) && (key.startsWith(typed) || key.includes(` ${typed}`)))
    .sort(
      (a, b) =>
        Number(b.own) - Number(a.own) ||
        Number(b.key.startsWith(typed)) - Number(a.key.startsWith(typed)) ||
        a.key.length - b.key.length ||
        a.key.localeCompare(b.key),
    )
    .slice(0, MAX_SUGGESTIONS)
    .map(({ name }) => name);
}
