import jwt from 'jsonwebtoken';
import { eq } from 'drizzle-orm';
import type { Profile } from 'passport-google-oauth20';
import { db } from '@config/database/db';
import { users } from '@config/database/schema';
import type { UserRow } from '@config/database/schema';
import { env, ACCESS_TOKEN_LIFETIME_MS, REFRESH_TOKEN_LIFETIME_MS } from '@config/env';

export async function upsertUser(profile: Profile): Promise<UserRow> {
  const email = profile.emails?.[0]?.value;
  if (!email) throw new Error('Google profile is missing an email address');

  const name = profile.displayName || email;
  const googleId = profile.id;

  const [user] = await db
    .insert(users)
    .values({ email, name, googleId, avatarUrl: null })
    .onConflictDoUpdate({
      target: users.googleId,
      // Only sync name on subsequent logins — never overwrite a custom avatar.
      set: { name },
    })
    .returning();

  return user;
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
