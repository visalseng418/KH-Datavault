/**
 * In-memory Trie (prefix tree) for autocomplete / prefix search.
 *
 * Lookup is O(k) where k = query length, independent of how many words
 * the trie holds — that's the whole point versus scanning an array.
 *
 * Insertion is reference-counted: inserting the same word twice and then
 * removing it once leaves the word in the trie. This matches how the
 * dataset index works (multiple datasets share the same tag/word).
 */

interface TrieNode {
  children: Map<string, TrieNode>;
  terminal: boolean;
  count: number;
  original: string | null; // preserve first-seen casing for display
}

function createNode(): TrieNode {
  return { children: new Map(), terminal: false, count: 0, original: null };
}

export class Trie {
  private root: TrieNode = createNode();

  insert(word: string): void {
    const key = word.trim().toLowerCase();
    if (!key) return;
    let node = this.root;
    for (const ch of key) {
      let next = node.children.get(ch);
      if (!next) {
        next = createNode();
        node.children.set(ch, next);
      }
      node = next;
    }
    node.terminal = true;
    node.count++;
    if (!node.original) node.original = word.trim();
  }

  /** Returns true if the word was found and at least one reference was removed. */
  remove(word: string): boolean {
    const key = word.trim().toLowerCase();
    if (!key) return false;
    let node = this.root;
    for (const ch of key) {
      const next = node.children.get(ch);
      if (!next) return false;
      node = next;
    }
    if (!node.terminal) return false;
    node.count--;
    if (node.count <= 0) {
      node.terminal = false;
      node.count = 0;
      node.original = null;
    }
    return true;
  }

  /** Returns up to `limit` words matching the prefix, ordered by insertion count desc. */
  suggest(prefix: string, limit: number): string[] {
    const key = prefix.trim().toLowerCase();
    if (!key) return [];

    let node = this.root;
    for (const ch of key) {
      const next = node.children.get(ch);
      if (!next) return [];
      node = next;
    }

    // Collect all terminal descendants. Using an explicit stack avoids
    // recursion overhead on deep branches.
    const matches: { word: string; count: number }[] = [];
    const stack: TrieNode[] = [node];
    while (stack.length > 0) {
      const cur = stack.pop()!;
      if (cur.terminal && cur.original) {
        matches.push({ word: cur.original, count: cur.count });
      }
      for (const child of cur.children.values()) stack.push(child);
    }

    matches.sort((a, b) => b.count - a.count);
    return matches.slice(0, limit).map((m) => m.word);
  }

  has(word: string): boolean {
    const key = word.trim().toLowerCase();
    if (!key) return false;
    let node = this.root;
    for (const ch of key) {
      const next = node.children.get(ch);
      if (!next) return false;
      node = next;
    }
    return node.terminal;
  }

  clear(): void {
    this.root = createNode();
  }
}
