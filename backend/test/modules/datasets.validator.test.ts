import { describe, it, expect } from 'vitest';
import {
  createDatasetSchema,
  updateDatasetSchema,
  listDatasetsSchema,
} from '@modules/datasets/datasets.validator';

// A minimal object that satisfies every required field — individual tests
// override just the one property they're exercising.
const validInput = {
  title: 'Cambodia GDP Data',
  description: 'A dataset covering GDP growth over the past two decades',
  category: 'economics',
};

describe('createDatasetSchema', () => {
  it('accepts a valid minimal payload', () => {
    expect(() => createDatasetSchema.parse(validInput)).not.toThrow();
  });

  it('rejects a title shorter than 3 characters', () => {
    expect(() => createDatasetSchema.parse({ ...validInput, title: 'ab' })).toThrow();
  });

  it('rejects a description shorter than 10 characters', () => {
    expect(() => createDatasetSchema.parse({ ...validInput, description: 'too short' })).toThrow();
  });

  it('rejects a category outside the known enum', () => {
    expect(() => createDatasetSchema.parse({ ...validInput, category: 'not-a-real-category' })).toThrow();
  });

  describe('isPublic preprocessing', () => {
    it('defaults to true when omitted entirely', () => {
      const result = createDatasetSchema.parse(validInput);
      expect(result.isPublic).toBe(true);
    });

    it('accepts the string "true" (multipart/form-data sends everything as strings)', () => {
      const result = createDatasetSchema.parse({ ...validInput, isPublic: 'true' });
      expect(result.isPublic).toBe(true);
    });

    it('treats the string "false" as false', () => {
      const result = createDatasetSchema.parse({ ...validInput, isPublic: 'false' });
      expect(result.isPublic).toBe(false);
    });

    it('also accepts a genuine boolean (e.g. from a JSON client, not just multipart)', () => {
      const result = createDatasetSchema.parse({ ...validInput, isPublic: true });
      expect(result.isPublic).toBe(true);
    });
  });

  describe('tags preprocessing', () => {
    it('defaults to an empty array when omitted', () => {
      const result = createDatasetSchema.parse(validInput);
      expect(result.tags).toEqual([]);
    });

    it('accepts a real array directly', () => {
      const result = createDatasetSchema.parse({ ...validInput, tags: ['cambodia', 'gdp'] });
      expect(result.tags).toEqual(['cambodia', 'gdp']);
    });

    it('parses a JSON-encoded string array (how multipart/form-data actually sends tags)', () => {
      const result = createDatasetSchema.parse({ ...validInput, tags: JSON.stringify(['cambodia', 'gdp']) });
      expect(result.tags).toEqual(['cambodia', 'gdp']);
    });

    it('rejects more than 5 tags', () => {
      const sixTags = ['a', 'b', 'c', 'd', 'e', 'f'];
      expect(() => createDatasetSchema.parse({ ...validInput, tags: sixTags })).toThrow();
    });

    it('rejects a tag with uppercase letters or spaces', () => {
      expect(() => createDatasetSchema.parse({ ...validInput, tags: ['Not Valid'] })).toThrow();
    });

    it('accepts lowercase-letters-numbers-hyphens tags', () => {
      const result = createDatasetSchema.parse({ ...validInput, tags: ['siem-reap-2024'] });
      expect(result.tags).toEqual(['siem-reap-2024']);
    });

    // Documents a real quirk: malformed JSON in the tags field doesn't reject
    // the whole request — the preprocess step's try/catch silently swallows
    // the parse failure and falls back to an empty array. Worth knowing this
    // is silent data loss (tags disappear) rather than a validation error
    // the user would ever see or get feedback on.
    it('silently falls back to empty tags when the tags string is not valid JSON', () => {
      const result = createDatasetSchema.parse({ ...validInput, tags: 'not-valid-json{{{' });
      expect(result.tags).toEqual([]);
    });
  });
});

describe('updateDatasetSchema', () => {
  it('rejects a payload where every field is omitted', () => {
    expect(() => updateDatasetSchema.parse({})).toThrow(/at least one field/i);
  });

  it('accepts a payload with just one field set', () => {
    expect(() => updateDatasetSchema.parse({ title: 'A New Title Here' })).not.toThrow();
  });

  it('still enforces per-field rules on whichever field is provided', () => {
    expect(() => updateDatasetSchema.parse({ title: 'ab' })).toThrow(); // still too short
  });

  it('still enforces the 5-tag max on partial updates', () => {
    expect(() => updateDatasetSchema.parse({ tags: ['a', 'b', 'c', 'd', 'e', 'f'] })).toThrow();
  });
});

describe('listDatasetsSchema', () => {
  it('applies defaults for sort, page, and limit when none are provided', () => {
    const result = listDatasetsSchema.parse({});
    expect(result.sort).toBe('recent');
    expect(result.page).toBe(1);
    expect(result.limit).toBe(20);
  });

  it('coerces page and limit from query-string strings into numbers', () => {
    // Every Express query param arrives as a string, even ?page=2 — z.coerce
    // is what makes '2' become the number 2 rather than failing validation.
    const result = listDatasetsSchema.parse({ page: '2', limit: '50' });
    expect(result.page).toBe(2);
    expect(result.limit).toBe(50);
  });

  it('rejects a limit above 100', () => {
    expect(() => listDatasetsSchema.parse({ limit: '500' })).toThrow();
  });

  it('wraps a single tags query param into a one-element array', () => {
    // ?tags=cambodia arrives as a bare string, not an array — this is the
    // same "?tags=x vs ?tags=x&tags=y" ambiguity Express itself has.
    const result = listDatasetsSchema.parse({ tags: 'cambodia' });
    expect(result.tags).toEqual(['cambodia']);
  });

  it('leaves a real array of tags untouched', () => {
    const result = listDatasetsSchema.parse({ tags: ['cambodia', 'tourism'] });
    expect(result.tags).toEqual(['cambodia', 'tourism']);
  });
});