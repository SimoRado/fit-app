import { describe, expect, it } from 'vitest';
import { compactHabitPicker, habitPickerWidth, paywallLayout, sheetMaximumHeight, wheelColumnWidth, windowClass } from '../src/core/deviceLayout';
import { tabBarLayout } from '../src/core/tabBarLayout';

const fixtures = [
  [320, 568], [360, 640], [360, 800], [390, 844], [430, 932],
  [360, 960], [568, 320], [600, 960], [768, 1024], [820, 1180],
  [1024, 768], [1024, 1366], [1200, 800], [1440, 900],
  [260, 640], [280, 720], [700, 450], [400, 300],
] as const;

describe('logical window compatibility', () => {
  it('classifies current window width without model-name assumptions', () => {
    expect([320, 360, 600, 840, 1200].map(windowClass)).toEqual([
      'extraCompact', 'compact', 'medium', 'expanded', 'large',
    ]);
    expect(windowClass(1024)).toBe('expanded');
  });

  it('keeps the navigation surface inside every fixture, including narrow split windows', () => {
    for (const [width] of fixtures) {
      for (const labels of [
        ['Home', 'Workouts', 'Nutrition', 'Habits', 'Progress'],
        ['Accueil', 'Entraînements', 'Alimentation', 'Habitudes', 'Progression'],
        ['الرئيسية', 'التمارين', 'التغذية', 'العادات', 'التقدم'],
      ]) {
        const bar = tabBarLayout(width, labels);
        expect(bar.left).toBeGreaterThanOrEqual(0);
        expect(bar.left + bar.width).toBeLessThanOrEqual(width);
        expect(bar.tabWidth).toBeGreaterThan(0);
        expect(bar.tabWidth * labels.length).toBeLessThanOrEqual(bar.width);
      }
    }
  });

  it('reserves a dismissal region above sheets in reduced-height windows', () => {
    for (const [, height] of fixtures) {
      const cap = sheetMaximumHeight(height, 24);
      expect(cap).toBeLessThanOrEqual(height - 48);
      expect(cap).toBeGreaterThanOrEqual(0);
    }
    expect(sheetMaximumHeight(320, 24)).toBe(272);
  });

  it('responds to repeated fold and resize transitions without retained geometry', () => {
    const widths = [320, 768, 320, 1024, 360];
    const bars = widths.map(width => tabBarLayout(width, ['Home', 'Train', 'Food', 'Habits', 'Stats']));
    expect(bars[0]).toEqual(bars[2]);
    expect(bars[1].left).toBeGreaterThan(bars[0].left);
    expect(bars[3].left).toBeGreaterThan(bars[1].left);
  });

  it('keeps the paywall art inside the padded viewport and stacks benefits for large text', () => {
    for (const width of [260, 320, 360, 390, 430, 600, 1024]) {
      const layout = paywallLayout(width, 1);
      expect(layout.heroWidth).toBeLessThanOrEqual(Math.max(0, Math.min(width, 560) - 40));
      expect(layout.stackBenefits).toBe(width < 360);
    }
    expect(paywallLayout(390, 1.5).stackBenefits).toBe(true);
    expect(paywallLayout(1024, 1).heroWidth).toBe(440);
  });

  it('fits the habit time wheel in short and narrow sheets', () => {
    expect(compactHabitPicker(262, 276)).toBe(true);
    expect(compactHabitPicker(600, 276)).toBe(false);
    expect(habitPickerWidth(260)).toBe(220);
    expect(habitPickerWidth(390)).toBe(260);
    expect(wheelColumnWidth(220, true)).toBe(60);
    expect(wheelColumnWidth(260, true)).toBe(64);
    expect(wheelColumnWidth(220, true) * 3 + 40).toBeLessThanOrEqual(habitPickerWidth(260));
  });
});
