import jwt from 'jsonwebtoken';
import { eq, sql } from 'drizzle-orm';
import type { Profile } from 'passport-google-oauth20';
import { db } from '@config/database/db';
import { users } from '@config/database/schema';
import type { UserRow } from '@config/database/schema';
import { env, ACCESS_TOKEN_LIFETIME_MS, REFRESH_TOKEN_LIFETIME_MS } from '@config/env';

export async function upsertUser(profile: Profile): Promise<{ user: UserRow; isNewUser: boolean }> {
  const email = profile.emails?.[0]?.value;
  if (!email) throw new Error('Google profile is missing an email address');

  const name = profile.displayName || email;
  const googleId = profile.id;
  const googleAvatarUrl = profile.photos?.[0]?.value ?? null;

  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.googleId, googleId));
  const isNewUser = !existing;

  const [user] = await db
    .insert(users)
    .values({ email, name, googleId, avatarUrl: googleAvatarUrl })
    .onConflictDoUpdate({
      target: users.googleId,
      // Sync name on every login. For avatar: keep any custom R2 upload (non-null),
      // otherwise fall back to Google's photo — covers users who signed up before
      // we started capturing the Google avatar.
      set: { name, avatarUrl: sql`COALESCE(${users.avatarUrl}, ${googleAvatarUrl})` },
    })
    .returning();

  return { user, isNewUser };
}

export function signAccessToken(user: Pick<UserRow, 'id' | 'email'>): string {
  return jwt.sign({ sub: user.id, email: user.email }, env.JWT_SECRET, {
    expiresIn: Math.floor(ACCESS_TOKEN_LIFETIME_MS / 1000),
  });
}

export function signRefreshToken(user: Pick<UserRow, 'id' | 'email'>): string {
  return jwt.sign({ sub: user.id, email: user.email }, env.JWT_SECRET, {
    expiresIn: Math.floor(REFRESH_TOKEN_LIFETIME_MS / 1000),
  });
}

export function verifyAccessToken(token: string): { id: string; email: string } | null {
  try {
    const payload = jwt.verify(token, env.JWT_SECRET) as { sub: string; email: string };
    return { id: payload.sub, email: payload.email };
  } catch {
    return null;
  }
}

export const verifyRefreshToken = verifyAccessToken;

export async function getUserById(id: string): Promise<UserRow | undefined> {
  const [user] = await db.select().from(users).where(eq(users.id, id));
  return user;
}
