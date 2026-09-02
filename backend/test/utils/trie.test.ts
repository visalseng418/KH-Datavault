import { describe, it, expect, beforeEach } from 'vitest';
import { Trie } from '@utils/trie';

describe('Trie', () => {
  let trie: Trie;

  // Fresh Trie before every test — prevents state leaking between test cases.
  beforeEach(() => {
    trie = new Trie();
  });

  describe('insert + has', () => {
    it('finds a word after inserting it', () => {
      trie.insert('cambodia');
      expect(trie.has('cambodia')).toBe(true);
    });

    it('does not find a word that was never inserted', () => {
      trie.insert('cambodia');
      expect(trie.has('tourism')).toBe(false);
    });

    it('is case-insensitive on lookup', () => {
      trie.insert('Cambodia');
      expect(trie.has('cambodia')).toBe(true);
      expect(trie.has('CAMBODIA')).toBe(true);
    });

    it('trims whitespace on insert and lookup', () => {
      trie.insert('  cambodia  ');
      expect(trie.has('cambodia')).toBe(true);
    });

    it('ignores an empty string insert', () => {
      trie.insert('');
      expect(trie.has('')).toBe(false);
    });
  });

  describe('reference-counted remove', () => {
    it('a word inserted once disappears after one removal', () => {
      trie.insert('cambodia');
      trie.remove('cambodia');
      expect(trie.has('cambodia')).toBe(false);
    });

    it('a word inserted three times survives two removals', () => {
      trie.insert('cambodia');
      trie.insert('cambodia');
      trie.insert('cambodia');
      trie.remove('cambodia');
      trie.remove('cambodia');
      expect(trie.has('cambodia')).toBe(true); // 1 reference still remaining
    });

    it('a word inserted three times disappears only after the third removal', () => {
      trie.insert('cambodia');
      trie.insert('cambodia');
      trie.insert('cambodia');
      trie.remove('cambodia');
      trie.remove('cambodia');
      trie.remove('cambodia');
      expect(trie.has('cambodia')).toBe(false);
    });

    it('removing a word that was never inserted returns false and changes nothing', () => {
      trie.insert('cambodia');
      const result = trie.remove('tourism');
      expect(result).toBe(false);
      expect(trie.has('cambodia')).toBe(true);
    });

    it('removing more times than inserted does not go negative or break has()', () => {
      trie.insert('cambodia');
      trie.remove('cambodia');
      trie.remove('cambodia'); // extra removal beyond the single insert
      expect(trie.has('cambodia')).toBe(false);
    });
  });

  describe('suggest (prefix search)', () => {
    it('returns matching words for a valid prefix', () => {
      trie.insert('cambodia');
      trie.insert('cameroon');
      const results = trie.suggest('cam', 10);
      expect(results.sort()).toEqual(['cambodia', 'cameroon']);
    });

    it('returns an empty array when nothing matches the prefix', () => {
      trie.insert('cambodia');
      expect(trie.suggest('xyz', 10)).toEqual([]);
    });

    it('returns an empty array for an empty query', () => {
      trie.insert('cambodia');
      expect(trie.suggest('', 10)).toEqual([]);
    });

    it('respects the limit argument', () => {
      trie.insert('cat');
      trie.insert('car');
      trie.insert('cap');
      trie.insert('can');
      const results = trie.suggest('ca', 2);
      expect(results).toHaveLength(2);
    });

    it('orders results by insertion count, most-referenced first', () => {
      trie.insert('cambodia'); // inserted once
      trie.insert('cameroon');
      trie.insert('cameroon');
      trie.insert('cameroon'); // inserted three times — should rank first
      const results = trie.suggest('cam', 10);
      expect(results[0]).toBe('cameroon');
    });

    it('preserves the original casing seen on first insert', () => {
      trie.insert('Cambodia');
      trie.insert('cambodia'); // same word, different casing, second insertion
      const results = trie.suggest('cam', 10);
      expect(results).toContain('Cambodia'); // first-seen casing wins
    });
  });

  describe('clear', () => {
    it('removes all words from the trie', () => {
      trie.insert('cambodia');
      trie.insert('tourism');
      trie.clear();
      expect(trie.has('cambodia')).toBe(false);
      expect(trie.has('tourism')).toBe(false);
      expect(trie.suggest('c', 10)).toEqual([]);
    });
  });
});