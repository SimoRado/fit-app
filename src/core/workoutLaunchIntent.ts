import * as Crypto from 'expo-crypto';

type Launch = { ownerId: string; routineId: string | null; expiresAt: number };
const launches = new Map<string, Launch>();

/** A route parameter alone is never authority to create a workout. */
export function issueWorkoutLaunchIntent(ownerId: string, routineId: string | null = null) {
  for (const [prior, launch] of launches) if (launch.expiresAt < Date.now()) launches.delete(prior);
  const token = Crypto.randomUUID();
  launches.set(token, { ownerId, routineId, expiresAt: Date.now() + 60_000 });
  return token;
}

export function consumeWorkoutLaunchIntent(token: string | undefined, ownerId: string, routineId: string | null) {
  if (!token) return false;
  const launch = launches.get(token);
  launches.delete(token);
  return !!launch && launch.ownerId === ownerId && launch.routineId === routineId && launch.expiresAt >= Date.now();
}
