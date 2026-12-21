// Reading and writing household profiles.

import { get, getAll, put, remove } from './db';
import type { GymDay, Profile } from './model';
import { DEFAULT_DEFICIT_KCAL, DEFAULT_GYM, DEFAULT_MACROS, DEFAULT_MEAL_SPLIT } from './model';

export function newProfile(): Profile {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    name: '',
    sex: 'vrouw',
    age: 40,
    heightCm: 170,
    weightKg: 75,
    goalWeightKg: 70,
    activity: 'licht',
    deficitKcal: DEFAULT_DEFICIT_KCAL,
    macros: { ...DEFAULT_MACROS },
    mealSplit: { ...DEFAULT_MEAL_SPLIT },
    gym: { ...DEFAULT_GYM },
    allergies: [],
    dietRestrictions: [],
    dislikes: [],
    createdAt: now,
    updatedAt: now,
  };
}

export async function listProfiles(): Promise<Profile[]> {
  const profiles = await getAll<Profile>('profiles');
  return profiles.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export function getProfile(id: string): Promise<Profile | undefined> {
  return get<Profile>('profiles', id);
}

export async function saveProfile(profile: Profile): Promise<void> {
  await put('profiles', { ...profile, updatedAt: new Date().toISOString() });
}

export async function deleteProfile(id: string): Promise<void> {
  await remove('profiles', id);
  const gymDays = await getAll<GymDay>('gymDays');
  await Promise.all(gymDays.filter((g) => g.profileId === id).map((g) => remove('gymDays', g.id)));
}

export async function isGymDay(profileId: string, date: string): Promise<boolean> {
  const record = await get<GymDay>('gymDays', `${profileId}|${date}`);
  return record?.gym ?? false;
}

export async function setGymDay(profileId: string, date: string, gym: boolean): Promise<void> {
  await put<GymDay>('gymDays', { id: `${profileId}|${date}`, profileId, date, gym });
}
