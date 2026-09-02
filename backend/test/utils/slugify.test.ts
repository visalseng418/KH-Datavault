import { describe, it, expect, vi } from 'vitest';

// slugify.ts also imports the live db config (used by generateUniqueSlug,
// the function we're NOT testing here). Mocking it means importing this
// file never touches env.ts or a real connection — keeps this a true
// zero-dependency unit test, and stops it breaking in CI where the real
// R2/Google/DB env vars won't exist.
vi.mock('@config/database/db', () => ({ db: {} }));

import { slugify } from '@utils/slugify';

describe('slugify', () => {
  it('lowercases and joins words with hyphens', () => {
    expect(slugify('Cambodia GDP Growth')).toBe('cambodia-gdp-growth');
  });

  it('collapses multiple spaces and explicit hyphens into a single hyphen', () => {
    expect(slugify('Cambodia -  Tourism   Report')).toBe('cambodia-tourism-report');
  });

  it('trims surrounding whitespace and strips trailing punctuation', () => {
    expect(slugify('  Cambodia!!  ')).toBe('cambodia');
  });

  it('converts underscores to hyphens', () => {
    expect(slugify('cambodia_gdp_data')).toBe('cambodia-gdp-data');
  });

  it('strips leading/trailing hyphens left over after cleanup', () => {
    expect(slugify('-Cambodia-')).toBe('cambodia');
  });

  it('preserves digits', () => {
    expect(slugify('Cambodia2023Report')).toBe('cambodia2023report');
  });

  it('strips punctuation that has no hyphen/space equivalent (e.g. &)', () => {
    expect(slugify('Health & Education')).toBe('health-education');
  });

  it('returns an empty string for whitespace-only input', () => {
    expect(slugify('   ')).toBe('');
  });

  // Documents a real, easy-to-miss edge case: the regex only special-cases
  // the ASCII hyphen ('-'). An en dash (–, U+2013) — which word processors
  // auto-insert when someone types "2000-2023" — isn't \w, \s, or the ASCII
  // '-', so it gets silently STRIPPED rather than converted to a hyphen,
  // fusing the numbers together instead of separating them.
  // This test locks in current behavior; if that's not what you actually
  // want, this is the test that should change once slugify.ts is fixed.
  it('strips (rather than converts) a unicode en dash, fusing adjacent numbers', () => {
    expect(slugify('Cambodia GDP Growth 2000–2023')).toBe('cambodia-gdp-growth-20002023');
  });
});