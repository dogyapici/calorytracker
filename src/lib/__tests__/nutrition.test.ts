import { describe, expect, it } from "vitest";
import { balanceCarbs, bmr, checkMacros, setMacro, computeRecipe, kcalFromMacros, macroTolerance, scaleFood, scaleNutrients, matchesMode, modeTargets, sumNutrients, TARGET_MODES } from "../nutrition";
import { addDays, isIsoDay, today } from "../dates";
import { hashPassword, verifyPassword } from "../password";

describe("nutrition", () => {
  it("computes Mifflin-St Jeor BMR", () => {
    expect(bmr("male", 80, 180, 30)).toBe(1780);
    expect(bmr("female", 60, 165, 30)).toBeCloseTo(1320.25);
  });

  const person = { sex: "male" as const, weightKg: 80, heightCm: 180, age: 30, activityFactor: 1.55 };

  it("derives mode targets from the total expenditure", () => {
    const t = modeTargets("cut", person, 2000);
    expect(t.tdee).toBe(2759);
    expect(t.kcal).toBe(2210);
    expect(t.delta).toBe(-549);
    expect(t.protein).toBe(160);
    expect(modeTargets("maintain", person, 2000).kcal).toBe(2760);
    expect(modeTargets("recomp", person, 2000).protein).toBe(176);
  });

  it("gives every mode macros that add up to its calories", () => {
    for (const m of TARGET_MODES) {
      for (const input of [person, null]) {
        const t = modeTargets(m.key, input, 2000);
        const macroKcal = t.protein * 4 + t.carbs * 4 + t.fat * 9;
        expect(Math.abs(macroKcal - t.kcal), m.key).toBeLessThan(15);
        expect(Math.min(t.protein, t.carbs, t.fat), m.key).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("caps big deficits and keeps low carb low", () => {
    const big = modeTargets("cut", { ...person, weightKg: 130, activityFactor: 1.9 }, 2000);
    expect(big.delta).toBeGreaterThanOrEqual(-755);
    const lc = modeTargets("low_carb", person, 2000);
    expect((lc.carbs * 4) / lc.kcal).toBeCloseTo(0.2, 1);
  });

  it("keeps the calories without a full profile", () => {
    const t = modeTargets("recomp", null, 1800);
    expect(t.kcal).toBe(1800);
    expect(t.tdee).toBeNull();
    expect(t.protein).toBe(Math.round((1800 * 0.35) / 4));
    expect(matchesMode(t, 1800, { protein: t.protein, carbs: t.carbs + 1, fat: t.fat })).toBe(true);
    expect(matchesMode(t, 1850, t)).toBe(false);
  });

  it("never suggests below a safe minimum", () => {
    const t = modeTargets("cut", { sex: "female", weightKg: 45, heightCm: 150, age: 70, activityFactor: 1.2 }, 2000);
    expect(t.kcal).toBe(1200);
  });

  it("scales and sums nutrients", () => {
    const half = scaleNutrients({ kcal: 200, protein: 10, carbs: 20, fat: 8 }, 50);
    expect(half).toEqual({ kcal: 100, protein: 5, carbs: 10, fat: 4 });
    expect(sumNutrients([half, half]).kcal).toBe(200);
  });
});

describe("dates", () => {
  it("validates and shifts days", () => {
    expect(isIsoDay("2026-09-26")).toBe(true);
    expect(isIsoDay("2026-9-26")).toBe(false);
    expect(addDays("2026-02-28", 1)).toBe("2026-03-01");
    expect(addDays("2026-01-01", -1)).toBe("2025-12-31");
  });

  it("uses Berlin time for today", () => {
    expect(today(new Date("2026-09-26T22:30:00Z"))).toBe("2026-09-27");
  });
});

describe("password", () => {
  it("verifies only the right password", async () => {
    const hash = await hashPassword("geheim123");
    expect(await verifyPassword("geheim123", hash)).toBe(true);
    expect(await verifyPassword("falsch", hash)).toBe(false);
  });
});

describe("computeRecipe", () => {
  const oats = { kcal: 372, protein: 13.5, carbs: 58.7, fat: 7, sugar: 0.7, saturatedFat: null, fiber: 10, salt: 0.02 };
  const milk = { kcal: 64, protein: 3.4, carbs: 4.8, fat: 3.5, sugar: 4.8, saturatedFat: 2.3, fiber: null, salt: 0.1 };

  it("averages ingredients per 100 g and splits into portions", () => {
    const r = computeRecipe([{ per100: oats, grams: 100 }, { per100: milk, grams: 300 }], 2);
    expect(r.totalGrams).toBe(400);
    expect(r.total.kcal).toBeCloseTo(372 + 192);
    expect(r.per100.kcal).toBeCloseTo(141);
    expect(r.servingGrams).toBe(200);
    // Fiber only known for oats: 10 g in 400 g.
    expect(r.per100.fiber).toBeCloseTo(2.5);
    expect(r.per100.saturatedFat).toBeCloseTo(1.725);
  });

  it("uses the cooked weight when given", () => {
    const r = computeRecipe([{ per100: oats, grams: 100 }], 1, 250);
    expect(r.per100.kcal).toBeCloseTo(148.8);
    expect(r.total.kcal).toBeCloseTo(372);
    expect(r.servingGrams).toBe(250);
  });

  it("handles an empty recipe", () => {
    const r = computeRecipe([], 4);
    expect(r.per100.kcal).toBe(0);
    expect(r.per100.fiber).toBeNull();
  });
});

describe("scaleFood", () => {
  it("scales optional nutrients and micros, keeping unknowns null", () => {
    const food = { kcal: 64, protein: 3.4, carbs: 4.8, fat: 3.5, sugar: 4.8, saturatedFat: null, fiber: null, salt: 0.1, micros: { calcium: 120 } };
    const e = scaleFood(food, 250);
    expect(e.kcal).toBe(160);
    expect(e.sugar).toBeCloseTo(12);
    expect(e.saturatedFat).toBeNull();
    expect(e.micros).toEqual({ calcium: 300 });
  });

  it("sums recipe micros per 100 g", () => {
    const a = { kcal: 100, protein: 0, carbs: 0, fat: 0, sugar: null, saturatedFat: null, fiber: null, salt: null, micros: { iron: 4 } };
    const b = { ...a, micros: {} };
    const r = computeRecipe([{ per100: a, grams: 100 }, { per100: b, grams: 100 }], 1);
    expect(r.per100.micros).toEqual({ iron: 2 });
  });
});

describe("macro targets", () => {
  it("turns percentages into grams that match the calorie goal", () => {
    const r = checkMacros(2000, "percent", { protein: 30, carbs: 40, fat: 30 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.grams).toEqual({ protein: 150, carbs: 200, fat: 67 });
    expect(Math.abs(kcalFromMacros(r.grams) - 2000)).toBeLessThanOrEqual(macroTolerance(2000));
  });

  it("rejects percentages that do not add up to 100", () => {
    const r = checkMacros(2000, "percent", { protein: 30, carbs: 40, fat: 20 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("90 %");
  });

  it("rejects grams that do not match the calorie goal", () => {
    const r = checkMacros(2000, "grams", { protein: 150, carbs: 150, fat: 67 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("1.803 kcal");
  });

  it("accepts matching grams and derives percentages", () => {
    const r = checkMacros(2000, "grams", { protein: 150, carbs: 200, fat: 67 });
    expect(r.ok && r.percent).toEqual({ protein: 30, carbs: 39.9, fat: 30.1 });
  });

  it("rejects negative or missing values", () => {
    expect(checkMacros(2000, "grams", { protein: -1, carbs: 300, fat: 70 }).ok).toBe(false);
    expect(checkMacros(2000, "percent", { protein: NaN, carbs: 50, fat: 50 }).ok).toBe(false);
  });

  it("balances carbs to the remaining calories", () => {
    expect(balanceCarbs(2000, { protein: 150, carbs: 0, fat: 67 })).toEqual({ protein: 150, carbs: 199, fat: 67 });
    expect(balanceCarbs(1000, { protein: 200, carbs: 0, fat: 50 })).toBeNull();
  });

  it("keeps suggested targets valid", () => {
    for (const m of TARGET_MODES) {
      const t = modeTargets(m.key, { sex: "female", weightKg: 62, heightCm: 168, age: 28, activityFactor: 1.375 }, 2000);
      expect(checkMacros(t.kcal, "grams", t).ok, m.key).toBe(true);
    }
  });
});

describe("meal split", () => {
  it("accepts whole percentages adding up to 100", async () => {
    const { checkMealSplit, DEFAULT_MEAL_SPLIT, mealTarget } = await import("../nutrition");
    expect(checkMealSplit(DEFAULT_MEAL_SPLIT).ok).toBe(true);
    expect(checkMealSplit({ breakfast: 30, lunch: 30, dinner: 30, snack: 5 })).toEqual({ ok: false, error: "Die Anteile ergeben 95 %, es müssen genau 100 % sein." });
    expect(checkMealSplit({ breakfast: 25.5, lunch: 34.5, dinner: 30, snack: 10 }).ok).toBe(false);
    expect(mealTarget(2000, DEFAULT_MEAL_SPLIT, "lunch")).toBe(700);
    expect(mealTarget(2000, null, "lunch")).toBe(700);
    expect(mealTarget(2000, { breakfast: 20, lunch: 40, dinner: 30, snack: 10 }, "lunch")).toBe(800);
  });
});

describe("setMacro", () => {
  it("keeps percentages at 100 by moving carbs", () => {
    const next = setMacro(2000, "percent", { protein: 30, carbs: 40, fat: 30 }, "protein", 35);
    expect(next).toEqual({ protein: 35, carbs: 35, fat: 30 });
  });

  it("moves fat when carbs change and clamps to what is left", () => {
    expect(setMacro(2000, "percent", { protein: 30, carbs: 40, fat: 30 }, "carbs", 90)).toEqual({ protein: 30, carbs: 70, fat: 0 });
  });

  it("keeps grams on the calorie target", () => {
    const next = setMacro(2000, "grams", { protein: 150, carbs: 200, fat: 67 }, "protein", 170);
    expect(next.protein).toBe(170);
    expect(checkMacros(2000, "grams", next).ok).toBe(true);
    const fat = setMacro(2000, "grams", next, "carbs", 150);
    expect(checkMacros(2000, "grams", fat).ok).toBe(true);
  });
});
