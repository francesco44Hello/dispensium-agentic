import type { CategoryMap, LearnedCategories } from '../types/category';
import { FALLBACK_CATEGORY } from '../constants/categories';

// Lowercase with accents removed, so 'Limón' matches 'limon' and 'crème fraîche' matches 'creme fraiche'.
function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

// Words are runs of letters and digits. Apostrophes and hyphens break words: "d'oliva" is 'd' and 'oliva',
// and 'coca-cola' is 'coca' and 'cola'.
function wordsOf(text: string): string[] {
  return text.split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 0);
}

// An English plural adds 's' or 'es' to a whole word, so 'apples' and 'peaches' match 'apple' and 'peach'.
function sameWord(itemWord: string, keywordWord: string): boolean {
  return itemWord === keywordWord || itemWord === `${keywordWord}s` || itemWord === `${keywordWord}es`;
}

// Generated plurals that are never used, because the word is also an English word: the plural of 'mora' is 'more'.
const NEVER_PLURALS: ReadonlySet<string> = new Set(['more']);

// Italian plurals change the ending, so they are generated from the singular keyword.
// '-ca'/'-ga' only take '-che'/'-ghe', so 'pesca' (peach) never becomes 'pesce' (fish).
function italianPlurals(word: string): string[] {
  const stem = word.slice(0, -1);
  let plurals: string[] = [];
  if (word.endsWith('ca') || word.endsWith('ga')) plurals = [`${stem}he`];
  else if (word.endsWith('co') || word.endsWith('go')) plurals = [`${stem}hi`, `${stem}i`];
  else if (word.endsWith('o') || word.endsWith('e')) plurals = [`${stem}i`];
  else if (word.endsWith('a')) plurals = [`${stem}e`];
  return plurals.filter((plural) => !NEVER_PLURALS.has(plural));
}

function samePluralWord(itemWord: string, keywordWord: string): boolean {
  return sameWord(itemWord, keywordWord) || italianPlurals(keywordWord).includes(itemWord);
}

type SameWord = (itemWord: string, keywordWord: string) => boolean;
type Candidate = { category: string; words: string[] };

// True when the keyword's words appear in the item as a run of whole words, in order.
function containsPhrase(itemWords: string[], keywordWords: string[], same: SameWord): boolean {
  for (let start = 0; start + keywordWords.length <= itemWords.length; start++) {
    if (keywordWords.every((word, offset) => same(itemWords[start + offset] ?? '', word))) return true;
  }
  return false;
}

// The longest keyword phrase wins, so 'pesca noce' beats 'pesca'. Ties go to the first candidate (map order).
function longestMatch(itemWords: string[], candidates: Candidate[], same: SameWord): string | null {
  let best: { category: string; length: number } | null = null;
  for (const { category, words } of candidates) {
    if (words.length === 0 || (best && words.length <= best.length)) continue;
    if (containsPhrase(itemWords, words, same)) best = { category, length: words.length };
  }
  return best?.category ?? null;
}

// Letters added, removed or changed, or two neighbours swapped (optimal string alignment distance).
function editDistance(a: string, b: string): number {
  const rows: number[][] = [];
  for (let i = 0; i <= a.length; i++) {
    const row: number[] = [i];
    for (let j = 1; j <= b.length; j++) {
      const prev = rows[i - 1];
      if (!prev) {
        row.push(j);
        continue;
      }
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let value = Math.min((prev[j] ?? 0) + 1, (row[j - 1] ?? 0) + 1, (prev[j - 1] ?? 0) + cost);
      const twoBack = rows[i - 2];
      if (twoBack && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        value = Math.min(value, (twoBack[j - 2] ?? 0) + 1);
      }
      row.push(value);
    }
    rows.push(row);
  }
  return rows[a.length]?.[b.length] ?? 0;
}

// Words under 5 letters are never guessed; 5-7 letters may be 1 edit off, 8 or more 2 edits.
function allowedEdits(word: string): number {
  if (word.length >= 8) return 2;
  return word.length >= 5 ? 1 : 0;
}

// The closest single-word keyword wins. If the closest ones belong to different categories, nothing is guessed.
function closestMatch(itemWords: string[], candidates: Candidate[]): string | null {
  let bestDistance = Infinity;
  const bestCategories = new Set<string>();
  for (const itemWord of itemWords) {
    const limit = allowedEdits(itemWord);
    if (limit === 0) continue;
    for (const { category, words } of candidates) {
      const keyword = words[0];
      if (words.length !== 1 || !keyword || Math.abs(keyword.length - itemWord.length) > limit) continue;
      const distance = editDistance(itemWord, keyword);
      if (distance > limit || distance > bestDistance) continue;
      if (distance < bestDistance) {
        bestDistance = distance;
        bestCategories.clear();
      }
      bestCategories.add(category);
    }
  }
  return bestCategories.size === 1 ? ([...bestCategories][0] ?? null) : null;
}

const keywordWordCache = new Map<string, string[]>();

function keywordWordsOf(keyword: string): string[] {
  let words = keywordWordCache.get(keyword);
  if (!words) {
    words = wordsOf(fold(keyword));
    keywordWordCache.set(keyword, words);
  }
  return words;
}

const mapCandidateCache = new WeakMap<CategoryMap, Candidate[]>();

function mapCandidates(map: CategoryMap): Candidate[] {
  let candidates = mapCandidateCache.get(map);
  if (!candidates) {
    candidates = Object.entries(map).flatMap(([category, keywords]) =>
      keywords.map((keyword) => ({ category, words: keywordWordsOf(keyword) })),
    );
    mapCandidateCache.set(map, candidates);
  }
  return candidates;
}

// The key a remembered name is stored under: lowercase, no accents, single spaces.
export function itemKey(name: string): string {
  return fold(name).replace(/\s+/g, ' ');
}

// First hit wins:
// 1. names the household taught it (Italian plurals too), so its own choice beats the built-in list;
// 2. built-in keywords as whole words, English plurals included (the original behaviour);
// 3. Italian plurals of built-in keywords ('pomodori' from 'pomodoro');
// 4. a close spelling ('potate' -> potato), only when nothing above matched and only one category is closest.
// Only whole words match, so 'pesce' (fish) never files 'pesca' (peach), and 'mela' (apple) never files 'melanzane'.
export function getCategory(itemName: string, map: CategoryMap, learned: LearnedCategories = {}): string {
  const itemWords = wordsOf(fold(itemName));
  // Learned names are shared data, so their words are computed here and never written to the cache.
  const learnedCandidates = Object.entries(learned).map(([name, category]) => ({ category, words: wordsOf(fold(name)) }));
  const builtIn = mapCandidates(map);

  return (
    longestMatch(itemWords, learnedCandidates, samePluralWord) ??
    longestMatch(itemWords, builtIn, sameWord) ??
    longestMatch(itemWords, builtIn, samePluralWord) ??
    closestMatch(itemWords, [...learnedCandidates, ...builtIn]) ??
    FALLBACK_CATEGORY
  );
}

// Households keep a copy of the keywords from when they were created, and rules forbid editing it.
// Merging the current defaults in keeps new keywords working for them, without writing anything.
export function mergeCategoryMaps(defaults: CategoryMap, stored: CategoryMap | null): CategoryMap {
  const defaultNames = Object.keys(defaults);
  const storedOnly = Object.keys(stored ?? {}).filter((category) => !defaultNames.includes(category));
  const merged: CategoryMap = {};
  for (const category of [...defaultNames, ...storedOnly]) {
    merged[category] = unique([...(defaults[category] ?? []), ...(stored?.[category] ?? [])]);
  }
  return merged;
}

// Keeps the first spelling of each keyword, so 'Milk' and 'milk' are the same keyword.
function unique(keywords: string[]): string[] {
  const seen = new Set<string>();
  return keywords.filter((keyword) => {
    const key = keyword.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
