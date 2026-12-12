import { describe, expect, it } from 'vitest';
import { buildSuggestionIndex, suggestItems } from '../utils/suggestItems';

const WORDS = ['cipolla', 'cipolle', 'erba cipollina', 'cider', 'caffè', 'milk', 'oat milk', 'cicoria', 'ciliegia', 'ciabatta'];
const index = buildSuggestionIndex([], WORDS);

describe('suggestItems', () => {
  it('offers products that start with the text, with a capital letter', () => {
    expect(suggestItems('cipo', index)).toEqual(['Cipolla', 'Cipolle', 'Erba cipollina']);
  });

  it('matches the start of any word, after the names that start with the text', () => {
    expect(suggestItems('mil', index)).toEqual(['Milk', 'Oat milk']);
  });

  it('does not match the middle of a word', () => {
    expect(suggestItems('polla', index)).toEqual([]);
  });

  it('ignores accents, capitals and extra spaces', () => {
    expect(suggestItems(' CAFF ', index)).toEqual(['Caffè']);
  });

  it('does not offer the exact text typed, even when only the accent differs', () => {
    expect(suggestItems('  CAFFE ', index)).toEqual([]);
  });

  it('waits for two letters', () => {
    expect(suggestItems('c', index)).toEqual([]);
    expect(suggestItems('  ', index)).toEqual([]);
  });

  it('offers at most four', () => {
    expect(suggestItems('ci', index)).toHaveLength(4);
  });

  it("puts the household's own names first, as they wrote them, and never repeats a name", () => {
    const own = buildSuggestionIndex(['Cipolle', 'cipolle di Tropea'], WORDS);
    expect(suggestItems('cip', own)).toEqual(['Cipolle', 'Cipolle di Tropea', 'Cipolla', 'Erba cipollina']);
  });

  it('leaves out names already on the list, and the exact text typed', () => {
    expect(suggestItems('cipo', index, ['CIPOLLE'])).toEqual(['Cipolla', 'Erba cipollina']);
    expect(suggestItems('cipolla', index)).toEqual([]);
  });
});
