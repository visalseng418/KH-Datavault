import jwt from 'jsonwebtoken';
import { eq } from 'drizzle-orm';
import type { Profile } from 'passport-google-oauth20';
import { db } from '@config/database/db';
import { users } from '@config/database/schema';
import type { UserRow } from '@config/database/schema';
import { env } from '@config/env';

export async function upsertUser(profile: Profile): Promise<UserRow> {
  const email = profile.emails?.[0]?.value;
  if (!email) throw new Error('Google profile is missing an email address');

  const name = profile.displayName || email;
  const avatarUrl = profile.photos?.[0]?.value ?? null;
  const googleId = profile.id;

  const [user] = await db
    .insert(users)
    .values({ email, name, googleId, avatarUrl })
    .onConflictDoUpdate({
      target: users.googleId,
      set: { name, avatarUrl },
    })
    .returning();

  return user;
}

export function signToken(user: Pick<UserRow, 'id' | 'email'>): string {
  return jwt.sign({ sub: user.id, email: user.email }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

export function verifyToken(token: string): { id: string; email: string } | null {
  try {
    const payload = jwt.verify(token, env.JWT_SECRET) as { sub: string; email: string };
    return { id: payload.sub, email: payload.email };
  } catch {
    return null;
  }
}

export async function getUserById(id: string): Promise<UserRow | undefined> {
  const [user] = await db.select().from(users).where(eq(users.id, id));
  return user;
}
