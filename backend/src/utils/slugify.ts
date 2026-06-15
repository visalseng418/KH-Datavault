import { eq } from 'drizzle-orm';
import { db } from '@config/database/db';
import { datasets } from '@config/database/schema';

export const slugify = (text: string): string =>
  text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');

export async function generateUniqueSlug(title: string): Promise<string> {
  const base = slugify(title);
  let slug = base;
  let attempt = 0;

  while (true) {
    const [existing] = await db
      .select({ id: datasets.id })
      .from(datasets)
      .where(eq(datasets.slug, slug));
    if (!existing) return slug;
    slug = `${base}-${++attempt}`;
  }
}
