import { describe, expect, it } from 'vitest';
import type { Nutrients, Profile } from './model';
import { DEFAULT_DEFICIT_KCAL, DEFAULT_GYM, DEFAULT_MACROS, DEFAULT_MEAL_SPLIT } from './model';
import {
  KCAL_PER_GRAM,
  bmrMifflinStJeor,
  dailyTarget,
  deviationPercent,
  deviationStatus,
  mealTargets,
  remainingMealTarget,
  sumNutrients,
} from './targets';

function profile(overrides: Partial<Profile> = {}): Profile {
  return {
    id: 'p1',
    name: 'Test',
    sex: 'man',
    age: 40,
    heightCm: 180,
    weightKg: 80,
    goalWeightKg: 75,
    activity: 'matig',
    deficitKcal: DEFAULT_DEFICIT_KCAL,
    macros: { ...DEFAULT_MACROS },
    mealSplit: { ...DEFAULT_MEAL_SPLIT },
    gym: { ...DEFAULT_GYM },
    allergies: [],
    dietRestrictions: [],
    dislikes: [],
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

/** Energy of a set of macros, with the same factors the app uses. */
function energy(n: Nutrients): number {
  return (
    n.protein * KCAL_PER_GRAM.protein +
    n.carbs * KCAL_PER_GRAM.carbs +
    n.fat * KCAL_PER_GRAM.fat +
    n.fibre * KCAL_PER_GRAM.fibre
  );
}

const zero: Nutrients = { kcal: 0, protein: 0, fibre: 0, fat: 0, carbs: 0 };

describe('bmrMifflinStJeor', () => {
  it('uses +5 for men', () => {
    // 10*80 + 6.25*180 - 5*40 + 5
    expect(bmrMifflinStJeor({ sex: 'man', weightKg: 80, heightCm: 180, age: 40 })).toBe(1730);
  });

  it('uses -161 for women', () => {
    // 10*65 + 6.25*165 - 5*35 - 161
    expect(bmrMifflinStJeor({ sex: 'vrouw', weightKg: 65, heightCm: 165, age: 35 })).toBeCloseTo(1345.25);
  });
});

describe('dailyTarget', () => {
  it('is BMR x activity factor minus the deficit', () => {
    const t = dailyTarget(profile());
    expect(t.tdee).toBeCloseTo(1730 * 1.55);
    expect(t.nutrients.kcal).toBeCloseTo(1730 * 1.55 - 500);
    expect(t.minimumApplied).toBe(false);
  });

  it('never goes below 1,200 kcal for women', () => {
    const t = dailyTarget(
      profile({ sex: 'vrouw', weightKg: 50, heightCm: 155, age: 60, goalWeightKg: 48, activity: 'zittend' }),
    );
    expect(t.plannedKcal).toBeLessThan(1200);
    expect(t.nutrients.kcal).toBe(1200);
    expect(t.minimumApplied).toBe(true);
  });

  it('never goes below 1,500 kcal for men', () => {
    const t = dailyTarget(profile({ weightKg: 60, heightCm: 165, age: 70, activity: 'zittend', deficitKcal: 800 }));
    expect(t.nutrients.kcal).toBe(1500);
    expect(t.minimumApplied).toBe(true);
  });

  it('sets protein from goal weight, fibre fixed, fat 30% of energy, carbs the rest', () => {
    const t = dailyTarget(profile());
    const kcal = t.nutrients.kcal;
    expect(t.nutrients.protein).toBeCloseTo(1.6 * 75);
    expect(t.nutrients.fibre).toBe(30);
    expect(t.nutrients.fat).toBeCloseTo((kcal * 0.3) / 9);
    expect(energy(t.nutrients)).toBeCloseTo(kcal);
    expect(t.carbsClamped).toBe(false);
  });

  it('uses edited macro settings', () => {
    const t = dailyTarget(profile({ macros: { proteinPerKgGoal: 2, fibreGrams: 35, fatPercent: 25 } }));
    expect(t.nutrients.protein).toBeCloseTo(150);
    expect(t.nutrients.fibre).toBe(35);
    expect(t.nutrients.fat).toBeCloseTo((t.nutrients.kcal * 0.25) / 9);
    expect(energy(t.nutrients)).toBeCloseTo(t.nutrients.kcal);
  });

  it('adds the gym bonus, 80% to carbs and 20% to protein, fat unchanged', () => {
    const rest = dailyTarget(profile());
    const gym = dailyTarget(profile(), { gymDay: true });
    expect(gym.gymBonusKcal).toBe(300);
    expect(gym.nutrients.kcal).toBeCloseTo(rest.nutrients.kcal + 300);
    expect(gym.nutrients.carbs - rest.nutrients.carbs).toBeCloseTo(60); // 240 kcal / 4
    expect(gym.nutrients.protein - rest.nutrients.protein).toBeCloseTo(15); // 60 kcal / 4
    expect(gym.nutrients.fat).toBeCloseTo(rest.nutrients.fat);
    expect(gym.nutrients.fibre).toBe(rest.nutrients.fibre);
    expect(energy(gym.nutrients)).toBeCloseTo(gym.nutrients.kcal);
  });

  it('keeps the expected weight loss the same on a gym day', () => {
    expect(dailyTarget(profile(), { gymDay: true }).lossKgPerWeek).toBeCloseTo(
      dailyTarget(profile()).lossKgPerWeek,
    );
  });

  it('does not warn about a 500 kcal deficit for an 80 kg man', () => {
    const t = dailyTarget(profile());
    expect(t.lossKgPerWeek).toBeCloseTo((500 * 7) / 7700);
    expect(t.lossTooFast).toBe(false);
  });

  it('warns when the planned loss is faster than 1% of body weight per week', () => {
    const t = dailyTarget(
      profile({ sex: 'vrouw', weightKg: 60, heightCm: 170, age: 30, goalWeightKg: 55, activity: 'actief', deficitKcal: 1000 }),
    );
    expect(t.lossKgPerWeek).toBeCloseTo((1000 * 7) / 7700);
    expect(t.lossPercentPerWeek).toBeGreaterThan(1);
    expect(t.lossTooFast).toBe(true);
  });

  it('bases the expected loss on the deficit left after the minimum', () => {
    const t = dailyTarget(
      profile({ sex: 'vrouw', weightKg: 50, heightCm: 155, age: 60, goalWeightKg: 48, activity: 'zittend' }),
    );
    expect(t.lossKgPerWeek).toBeCloseTo(((t.tdee - 1200) * 7) / 7700);
  });

  it('clamps carbs at 0 when protein, fat and fibre already use all energy', () => {
    const t = dailyTarget(profile({ macros: { proteinPerKgGoal: 6, fibreGrams: 30, fatPercent: 40 } }));
    expect(t.nutrients.carbs).toBe(0);
    expect(t.carbsClamped).toBe(true);
  });
});

describe('mealTargets', () => {
  it('splits the day by the meal split and adds back up to the day', () => {
    const daily = dailyTarget(profile()).nutrients;
    const meals = mealTargets(daily, { ontbijt: 25, lunch: 30, diner: 35, tussendoor: 10 });
    expect(meals.lunch.kcal).toBeCloseTo(daily.kcal * 0.3);
    expect(meals.diner.protein).toBeCloseTo(daily.protein * 0.35);
    const total = sumNutrients(Object.values(meals));
    expect(total.kcal).toBeCloseTo(daily.kcal);
    expect(total.carbs).toBeCloseTo(daily.carbs);
  });

  it('normalises a split that does not add up to 100', () => {
    const daily: Nutrients = { kcal: 2000, protein: 100, fibre: 30, fat: 60, carbs: 250 };
    const meals = mealTargets(daily, { ontbijt: 1, lunch: 1, diner: 2, tussendoor: 0 });
    expect(meals.diner.kcal).toBeCloseTo(1000);
    expect(meals.tussendoor.kcal).toBe(0);
  });
});

describe('remainingMealTarget', () => {
  const daily: Nutrients = { kcal: 2000, protein: 120, fibre: 30, fat: 66, carbs: 220 };
  const split = { ontbijt: 25, lunch: 30, diner: 35, tussendoor: 10 };

  it('equals the plain meal share when nothing was eaten', () => {
    const t = remainingMealTarget(daily, split, 'lunch', zero, []);
    expect(t.kcal).toBeCloseTo(600);
    expect(t.protein).toBeCloseTo(36);
  });

  it('divides what is left over the meals not eaten yet', () => {
    const eaten: Nutrients = { kcal: 600, protein: 20, fibre: 5, fat: 20, carbs: 80 };
    const t = remainingMealTarget(daily, split, 'lunch', eaten, ['ontbijt']);
    const share = 30 / (30 + 35 + 10);
    expect(t.kcal).toBeCloseTo(1400 * share); // 560
    expect(t.protein).toBeCloseTo(100 * share);
    expect(t.fibre).toBeCloseTo(25 * share);
  });

  it('gives dinner everything that is left once the other meals are eaten', () => {
    const eaten: Nutrients = { kcal: 1300, protein: 70, fibre: 18, fat: 40, carbs: 150 };
    const t = remainingMealTarget(daily, split, 'diner', eaten, ['ontbijt', 'lunch', 'tussendoor']);
    expect(t.kcal).toBeCloseTo(700);
    expect(t.carbs).toBeCloseTo(70);
  });

  it('counts the planned meal as open even if something was logged for it', () => {
    const t = remainingMealTarget(daily, split, 'lunch', zero, ['lunch']);
    expect(t.kcal).toBeCloseTo(600);
  });

  it('never goes below 0 when more was eaten than the target', () => {
    const eaten: Nutrients = { kcal: 2500, protein: 150, fibre: 10, fat: 90, carbs: 250 };
    const t = remainingMealTarget(daily, split, 'diner', eaten, ['ontbijt', 'lunch']);
    expect(t.kcal).toBe(0);
    expect(t.protein).toBe(0);
    expect(t.fibre).toBeGreaterThan(0); // fibre is still short
  });
});

describe('deviationStatus', () => {
  it('is green within 5%', () => {
    expect(deviationStatus(100, 100)).toBe('groen');
    expect(deviationStatus(105, 100)).toBe('groen');
    expect(deviationStatus(95, 100)).toBe('groen');
  });

  it('is orange within 15%', () => {
    expect(deviationStatus(106, 100)).toBe('oranje');
    expect(deviationStatus(85, 100)).toBe('oranje');
  });

  it('is red beyond 15%', () => {
    expect(deviationStatus(116, 100)).toBe('rood');
    expect(deviationStatus(50, 100)).toBe('rood');
  });

  it('handles a target of 0', () => {
    expect(deviationStatus(0, 0)).toBe('groen');
    expect(deviationStatus(10, 0)).toBe('rood');
  });

  it('reports the deviation in percent', () => {
    expect(deviationPercent(110, 100)).toBeCloseTo(10);
    expect(deviationPercent(90, 100)).toBeCloseTo(-10);
  });
});
