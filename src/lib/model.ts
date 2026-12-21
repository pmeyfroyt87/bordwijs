// Data types shared by the whole app. Everything is stored on the phone in
// IndexedDB (see db.ts); every stored record has a string `id`.

export type Sex = 'man' | 'vrouw';

export type ActivityLevel = 'zittend' | 'licht' | 'matig' | 'actief' | 'zeer_actief';

export type MealType = 'ontbijt' | 'lunch' | 'diner' | 'tussendoor';

export const MEAL_TYPES: readonly MealType[] = ['ontbijt', 'lunch', 'diner', 'tussendoor'];

/** The five values the app steers on, in priority order. */
export interface Nutrients {
  kcal: number;
  protein: number; // g
  fibre: number; // g
  fat: number; // g
  carbs: number; // g, available carbohydrates (without fibre, as in NEVO)
}

export const NUTRIENT_KEYS: readonly (keyof Nutrients)[] = ['kcal', 'protein', 'fibre', 'fat', 'carbs'];

export interface MacroSettings {
  proteinPerKgGoal: number; // g protein per kg of goal weight
  fibreGrams: number; // g fibre per day
  fatPercent: number; // % of daily energy from fat
}

/** Share of the daily target per meal, in percent. Should add up to 100. */
export type MealSplit = Record<MealType, number>;

export interface GymSettings {
  bonusKcal: number; // extra kcal on a gym day
  carbPercent: number; // % of the bonus that goes to carbs; the rest goes to protein
}

export interface Profile {
  id: string;
  name: string;
  sex: Sex;
  age: number; // years
  heightCm: number;
  weightKg: number; // current weight
  goalWeightKg: number;
  activity: ActivityLevel;
  deficitKcal: number; // planned daily deficit
  macros: MacroSettings;
  mealSplit: MealSplit;
  gym: GymSettings;
  allergies: string[];
  dietRestrictions: string[];
  dislikes: string[];
  createdAt: string; // ISO timestamp
  updatedAt: string;
}

/** Whether a person goes to the gym on a given day. id = `${profileId}|${date}`. */
export interface GymDay {
  id: string;
  profileId: string;
  date: string; // YYYY-MM-DD, local time
  gym: boolean;
}

/** One key/value setting. */
export interface SettingRecord {
  id: SettingKey;
  value: unknown;
}

export type SettingKey =
  | 'apiKey'
  | 'model'
  | 'firstUseAt'
  | 'lastBackupAt'
  | 'backupReminderSnoozedUntil';

/** Token usage of one Claude API call, for the cost overview in Settings. */
export interface UsageRecord {
  id: string;
  at: string; // ISO timestamp
  model: string;
  purpose: string; // e.g. 'test', 'ingredients', 'recipe'
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  costUsd: number;
}

export const DEFAULT_MACROS: MacroSettings = {
  proteinPerKgGoal: 1.6,
  fibreGrams: 30,
  fatPercent: 30,
};

export const DEFAULT_MEAL_SPLIT: MealSplit = {
  ontbijt: 25,
  lunch: 30,
  diner: 35,
  tussendoor: 10,
};

export const DEFAULT_GYM: GymSettings = {
  bonusKcal: 300,
  carbPercent: 80,
};

export const DEFAULT_DEFICIT_KCAL = 500;
