// Daily and per-meal targets. Pure functions only, so they can be unit tested.
//
// Daily target = BMR (Mifflin-St Jeor) x activity factor - deficit, never below
// 1,200 kcal (women) or 1,500 kcal (men). Macros: protein per kg of goal weight,
// a fixed amount of fibre, fat as a share of energy, carbohydrates the rest.
// Energy factors follow EU labelling, as NEVO does: protein and carbohydrates
// 4 kcal/g, fat 9 kcal/g, fibre 2 kcal/g.

import type { ActivityLevel, MealSplit, MealType, Nutrients, Profile, Sex } from './model';
import { MEAL_TYPES, NUTRIENT_KEYS } from './model';

export const ACTIVITY_FACTORS: Record<ActivityLevel, number> = {
  zittend: 1.2,
  licht: 1.375,
  matig: 1.55,
  actief: 1.725,
  zeer_actief: 1.9,
};

export const KCAL_PER_GRAM = { protein: 4, carbs: 4, fat: 9, fibre: 2 } as const;

export const MIN_DAILY_KCAL: Record<Sex, number> = { vrouw: 1200, man: 1500 };

/** Roughly the energy in 1 kg of body fat. */
export const KCAL_PER_KG_BODY_FAT = 7700;

/** Warn when the planned loss is faster than this share of body weight per week. */
export const MAX_SAFE_LOSS_PER_WEEK = 0.01;

export function bmrMifflinStJeor(p: Pick<Profile, 'sex' | 'weightKg' | 'heightCm' | 'age'>): number {
  const base = 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age;
  return p.sex === 'man' ? base + 5 : base - 161;
}

export interface DailyTarget {
  bmr: number;
  tdee: number; // energy use per day: BMR x activity factor
  plannedKcal: number; // tdee - deficit, before the minimum
  minimumKcal: number;
  minimumApplied: boolean; // true when the minimum raised the target
  gymBonusKcal: number; // 0 on a non-gym day
  nutrients: Nutrients; // the target for the day, gym bonus included
  lossKgPerWeek: number; // expected loss from the actual deficit
  lossPercentPerWeek: number; // the same, as % of current weight
  lossTooFast: boolean;
  carbsClamped: boolean; // true when protein, fat and fibre leave no room for carbs
}

export function dailyTarget(profile: Profile, opts: { gymDay?: boolean } = {}): DailyTarget {
  const bmr = bmrMifflinStJeor(profile);
  const tdee = bmr * ACTIVITY_FACTORS[profile.activity];
  const plannedKcal = tdee - profile.deficitKcal;
  const minimumKcal = MIN_DAILY_KCAL[profile.sex];
  const minimumApplied = plannedKcal < minimumKcal;
  const baseKcal = Math.max(plannedKcal, minimumKcal);

  const protein = profile.macros.proteinPerKgGoal * profile.goalWeightKg;
  const fibre = profile.macros.fibreGrams;
  const fat = (baseKcal * profile.macros.fatPercent) / 100 / KCAL_PER_GRAM.fat;
  const carbKcal =
    baseKcal - protein * KCAL_PER_GRAM.protein - fat * KCAL_PER_GRAM.fat - fibre * KCAL_PER_GRAM.fibre;
  const carbsClamped = carbKcal < 0;
  const carbs = Math.max(0, carbKcal) / KCAL_PER_GRAM.carbs;

  const gymBonusKcal = opts.gymDay ? profile.gym.bonusKcal : 0;
  const gymCarbShare = profile.gym.carbPercent / 100;

  const nutrients: Nutrients = {
    kcal: baseKcal + gymBonusKcal,
    protein: protein + (gymBonusKcal * (1 - gymCarbShare)) / KCAL_PER_GRAM.protein,
    fibre,
    fat,
    carbs: carbs + (gymBonusKcal * gymCarbShare) / KCAL_PER_GRAM.carbs,
  };

  // The gym bonus covers the extra energy used, so it doesn't change the deficit.
  const actualDeficit = Math.max(0, tdee - baseKcal);
  const lossKgPerWeek = (actualDeficit * 7) / KCAL_PER_KG_BODY_FAT;
  const lossPercentPerWeek = profile.weightKg > 0 ? (lossKgPerWeek / profile.weightKg) * 100 : 0;

  return {
    bmr,
    tdee,
    plannedKcal,
    minimumKcal,
    minimumApplied,
    gymBonusKcal,
    nutrients,
    lossKgPerWeek,
    lossPercentPerWeek,
    lossTooFast: lossPercentPerWeek > MAX_SAFE_LOSS_PER_WEEK * 100,
    carbsClamped,
  };
}

function scale(n: Nutrients, factor: number): Nutrients {
  return {
    kcal: n.kcal * factor,
    protein: n.protein * factor,
    fibre: n.fibre * factor,
    fat: n.fat * factor,
    carbs: n.carbs * factor,
  };
}

function splitTotal(split: MealSplit, meals: readonly MealType[]): number {
  return meals.reduce((sum, m) => sum + Math.max(0, split[m]), 0);
}

/** The daily target divided over the meals by the meal split (normalised to 100%). */
export function mealTargets(daily: Nutrients, split: MealSplit): Record<MealType, Nutrients> {
  const total = splitTotal(split, MEAL_TYPES);
  const result = {} as Record<MealType, Nutrients>;
  for (const meal of MEAL_TYPES) {
    result[meal] = scale(daily, total > 0 ? Math.max(0, split[meal]) / total : 0);
  }
  return result;
}

/**
 * The target for one meal, taking into account what was already eaten today.
 *
 * What's left of the day (daily target minus eaten, never below 0) is divided
 * over the meals that haven't been eaten yet, in proportion to their share in
 * the meal split. The meal being planned always counts as not eaten yet.
 * Example: at lunch, with breakfast logged, lunch gets 30 / (30 + 35 + 10) of
 * what's left.
 */
export function remainingMealTarget(
  daily: Nutrients,
  split: MealSplit,
  meal: MealType,
  eaten: Nutrients,
  mealsEaten: readonly MealType[],
): Nutrients {
  const open = MEAL_TYPES.filter((m) => m === meal || !mealsEaten.includes(m));
  const total = splitTotal(split, open);
  const share = total > 0 ? Math.max(0, split[meal]) / total : 1;
  const result = {} as Nutrients;
  for (const key of NUTRIENT_KEYS) {
    result[key] = Math.max(0, daily[key] - eaten[key]) * share;
  }
  return result;
}

export function sumNutrients(items: readonly Nutrients[]): Nutrients {
  const total: Nutrients = { kcal: 0, protein: 0, fibre: 0, fat: 0, carbs: 0 };
  for (const item of items) {
    for (const key of NUTRIENT_KEYS) total[key] += item[key];
  }
  return total;
}

export type DeviationStatus = 'groen' | 'oranje' | 'rood';

/** Green within 5% of the target, orange within 15%, red beyond that. */
export function deviationStatus(actual: number, target: number): DeviationStatus {
  if (target <= 0) return Math.abs(actual) < 0.5 ? 'groen' : 'rood';
  const deviation = Math.abs(actual - target) / target;
  // A tiny tolerance so that exactly 5% (after floating point) still counts as green.
  if (deviation <= 0.05 + 1e-9) return 'groen';
  if (deviation <= 0.15 + 1e-9) return 'oranje';
  return 'rood';
}

/** Deviation in percent, e.g. +4.2 or -12.0. */
export function deviationPercent(actual: number, target: number): number {
  if (target <= 0) return 0;
  return ((actual - target) / target) * 100;
}
