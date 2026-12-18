import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { perimeterStroke, roundedSquareOutline } from '../src/core/voltGeometry';

const read = (path: string) => readFileSync(path, 'utf8');
const tabs = ['index', 'workouts', 'nutrition', 'habits', 'progress'] as const;

describe('skeleton to content hand-over', () => {
  it('the tab cover and every page draw the same TabSkeleton, header included', () => {
    expect(read('src/ui/TabTransitionCover.tsx')).toContain('<TabSkeletonCover route={route}/>');
    const skeletons = read('src/ui/TabSkeletons.tsx');
    expect(skeletons).toContain('<TabSkeleton route={route}/>');
    // The cover frame matches Page: same gutters, top inset, max width and gap.
    expect(skeletons).toContain('paddingHorizontal: spacing.screen, paddingTop: insets.top + 4');
    expect(read('src/ui/components.tsx')).toContain('paddingHorizontal: spacing.screen, paddingTop: insets.top + 4');
    for (const tab of tabs) {
      const screen = read(`src/app/(tabs)/${tab}.tsx`);
      const at = screen.indexOf(`<TabSkeleton route="${tab}"/>`);
      expect(at, tab).toBeGreaterThan(0);
      // Inside a Page with no title of its own.
      expect(screen.lastIndexOf('<Page title="">', at), tab).toBeGreaterThan(screen.lastIndexOf('</Page>', at));
    }
  });
  it('never renders a real title above a placeholder', () => {
    // Loading pages pass an empty title, so Page renders no header of its own.
    for (const tab of tabs) expect(read(`src/app/(tabs)/${tab}.tsx`), tab).not.toMatch(/<(Home|Nutrition|Train|Habits|Progress)Skeleton/);
    expect(read('src/ui/TabSkeletons.tsx')).not.toContain('Horseshoe');
  });
  it('Nutrition skeleton follows the new page: calorie bar, three macro rows, four meals', () => {
    const body = read('src/ui/TabSkeletons.tsx');
    const nutrition = body.slice(body.indexOf('function NutritionBody'), body.indexOf('function TrainBody'));
    expect(nutrition).toContain('<CalorieCardSkeleton');
    expect(nutrition).toContain('[0, 1, 2].map');
    expect(nutrition).toContain('[0, 1, 2, 3].map');
    expect(nutrition).not.toMatch(/length: 7/);
  });
});

describe('Home week squares', () => {
  it('Volt Light fills every square in the Daily progress dark blue; other themes unchanged', () => {
    const home = read('src/app/(tabs)/index.tsx');
    expect(home).toContain("const stroke = p.style === 'volt' && p.light ? p.accent : isToday ? p.lime : p.light ? p.text : p.accent;");
    expect(home).toContain('color={p.light ? p.accent : p.q1}');
  });
  it('perimeter fill stays percentage based at 0, partial and 100%', () => {
    const outline = roundedSquareOutline(40, 3.5, 12);
    expect(perimeterStroke(0, outline.length).kind).not.toBe('full');
    expect(perimeterStroke(0.5, outline.length).kind).toBe('partial');
    expect(perimeterStroke(1, outline.length).kind).toBe('full');
  });
});

describe('bottom sheet handle', () => {
  const sheet = read('src/ui/BottomSheet.tsx');
  it('keeps the drag zone as real views so the handle grabs the sheet', () => {
    expect(sheet).toContain('<View {...pan.panHandlers} collapsable={false}');
    expect(sheet).toContain("<View accessible={false} collapsable={false} style={{ alignSelf: 'stretch', height: 28");
  });
  it('drag, X, backdrop and back share close() (and its guard); a refused drag springs back', () => {
    expect(sheet).toContain('onPanResponderRelease: (_, g) => { if (sheetShouldDismiss(g.dy, g.vy)) closeRef.current(); else settle(); }');
    expect(sheet).toContain('onRequestClose={() => close()}');
    expect(sheet).toContain('A drag that was refused by the guard returns to the resting position');
  });
});

describe('neon segmented selection', () => {
  it('the lime thumb uses the shared neon border on an absolutely positioned overlay', () => {
    expect(read('src/ui/NutritionSheets.tsx')).toContain('backgroundColor: lime ? colors.sun : colors.c8, ...(lime ? { borderWidth: 1, borderColor: colors.brightButtonBorder } : {})');
  });
});

describe('Habits neon borders', () => {
  const habits = read('src/app/(tabs)/habits.tsx');
  it('a done neon completion check gets the shared border as a fading overlay', () => {
    expect(habits).toContain('neon={colors.solid === p.lime}');
    expect(habits).toContain("{neon && <Animated.View pointerEvents=\"none\" style={[{ position: 'absolute', top: 0, left: 0, width: RING, height: RING, borderRadius: RING / 2, borderWidth: 1, borderColor: p.brightButtonBorder }, borderStyle]}/>}");
  });
  it('neon action tiles and the dark history selector use the same token; the add button already does', () => {
    expect(read('src/ui/voltKit.tsx')).toContain('...(tile === p.lime ? { borderWidth: 1, borderColor: p.brightButtonBorder } : null)');
    expect(read('src/ui/HabitHistorySheet.tsx')).toContain('...(light ? null : { borderWidth: 1, borderColor: p.brightButtonBorder })');
    expect(read('src/ui/voltKit.tsx')).toContain("borderColor: accent ? p.accentButtonBorder : p.borderStrong");
    expect(habits).toContain('<CircleButton icon="add" tone="accent" label="New habit"');
  });
  it('decorative indicators stay borderless', () => {
    expect(habits).toContain("backgroundColor: p.lime }}><Text style={{ color: brand.ink, fontFamily: fonts.bold, fontSize: 10.5 }}>Now</Text>");
    expect(habits).toContain("<View style={{ flex: 1, height: 1.5, backgroundColor: p.lime }}/>");
  });
});

describe('Pro upsell button on locked calendars', () => {
  it('uses the shared neon border', () => {
    expect(read('src/ui/HistoryCalendar.tsx')).toContain('backgroundColor: light ? brand.orchid : p.lime, borderWidth: 1, borderColor: p.brightButtonBorder }}>');
  });
});
