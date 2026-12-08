import { describe, expect, it } from 'vitest';
import { catalogIds, motivationCard } from '../src/core/motivationCatalog';
import { hashSeed, type DeckState } from '../src/core/motivationDeck';
import type { FoodEntry, NutritionTarget } from '../src/data/nutrition';
import type { Habit, HabitProgress, Routine, RoutineExercise, Workout } from '../src/core/types';
import { buildWidgetSnapshots, neutralSnapshots, nextLocalMidnight, staleForTomorrow, validWidgetUrl, validateSnapshots, type WidgetInput } from '../src/widgets/model';
import { timelineSignature, WidgetPublishGate, WidgetTimelineController, type TimelineWidgets } from '../src/widgets/publishGate';

const day = '2026-12-04';
const owner = 'profile-one';
const food = (id: string, kcal: number, protein = 0, carbs = 0, fat = 0, ownerId = owner): FoodEntry => ({
  id, owner_id: ownerId, day, meal: 'lunch', name: 'Private food', kcal, protein, carbs, fat,
  food_id: null, catalog_food_id: null, grams: null, kcal_100: null, protein_100: null, carbs_100: null, fat_100: null, created_at: day,
});
const target = (kcal: number): NutritionTarget => ({ id: 'target', owner_id: owner, effective_day: day, created_at: day, kcal, protein: 80, carbs: 150, fat: 60 });
const habit = (id: string, partial: Partial<Habit> = {}): Habit => ({
  id, owner_id: owner, name: id, description: '', category: '', icon: '', frequency: 'daily', days: '', weekly_target: 7,
  start_date: '2026-01-01', archived: 0, reminder_time: null, created_at: day, ...partial,
});
const routine = (id: string): Routine => ({ id, owner_id: owner, name: 'Strength day', created_at: day });
const workout = (id: string, completed: number, status?: Workout['session_status']): Workout => ({
  id, owner_id: owner, name: 'Strength day', day, started_at: day, duration_min: 30, notes: '', completed, created_at: day, session_status: status,
});
const deck = (ids = catalogIds().slice(0, 10)): DeckState => ({ v: 1, day, ids, recent: [] });
const input = (changes: Partial<WidgetInput> = {}): WidgetInput => ({
  day, language: 'en', style: 'volt', appearance: 'shore', showData: true, showNames: false, ownerId: owner, isPremium: false,
  habits: [], completions: [], progress: [], foods: [], nutritionTarget: null, workouts: [], openWorkout: null, routines: [], routineLinks: [], exercises: [], preferences: [], restDays: [], deck: deck(),
  ...changes,
});

describe('native widget snapshots', () => {
  it('shows actual daily nutrition, partial targets, overage, and excludes another owner', () => {
    const out = buildWidgetSnapshots(input({ foods: [food('one', 1200, 60, 100, 45), food('foreign', 900, 99, 99, 99, 'another')], nutritionTarget: target(1000) })).nutrition;
    expect(out.consumed).toBe('1,200');
    expect(out.balanceLabel).toBe('Over target');
    expect(out.balance).toBe('200');
    expect(out.ratio).toBe(1);
    expect(out.macros.map(m => m.value)).toEqual(['60 g', '100 g', '45 g']);
    expect(out.macros[0].target).toBe('80 g');
    expect(out.accessibility).toContain('Target 1,000 kcal');
    expect(JSON.stringify(out)).not.toContain('Private food');
  });

  it('handles empty food, missing calorie target, and missing macro goals', () => {
    const empty = buildWidgetSnapshots(input()).nutrition;
    expect([empty.consumed, empty.target, empty.ratio]).toEqual(['0', '—', 0]);
    const goal = { ...target(2000), protein: 0 };
    expect(buildWidgetSnapshots(input({ nutritionTarget: goal })).nutrition.macros[0].target).toBe('—');
  });

  it('uses scheduled habits and measured progress, including a partial ratio', () => {
    const quantity = habit('water', { habit_type: 'quantity', target_value: 2, unit: 'L' });
    const yes = habit('walk');
    const off = habit('off', { frequency: 'days', days: '1', archived: 0 });
    const progress: HabitProgress = { id: 'p', habit_id: 'water', day, amount: 1, target_snapshot: 2, unit_snapshot: 'L', updated_at: day };
    const out = buildWidgetSnapshots(input({ habits: [quantity, yes, off], progress: [progress], completions: [{ id: 'c', habit_id: 'walk', day, created_at: day }], showNames: true })).habits;
    expect([out.done, out.total, out.ratio]).toEqual(['1', '2', 0.75]);
    expect(out.small.items[0]).toMatchObject({ name: 'water', done: false, progress: '1 / 2 L', ratio: 0.5 });
  });

  it('handles no scheduled habits, all complete, edited and deleted habits', () => {
    expect(buildWidgetSnapshots(input()).habits.message).toBe('Add your first habit in Cubyfit');
    const complete = { id: 'c', habit_id: 'walk', day, created_at: day };
    expect(buildWidgetSnapshots(input({ habits: [habit('walk')], completions: [complete] })).habits.message).toBe('Great work today');
    expect(buildWidgetSnapshots(input({ habits: [habit('walk', { archived: 1 })], completions: [complete] })).habits.total).toBe('0');
    expect(buildWidgetSnapshots(input({ completions: [complete] })).habits.done).toBe('0');
  });

  it('honors rest and one-day overrides before the weekly routine', () => {
    const weekday = new Date(`${day}T12:00:00`).getDay();
    const preferences = [{ key: 'training.weekly-plan.v1', value: JSON.stringify([{ weekday, kind: 'routine', routineId: 'r' }]) }];
    const links: RoutineExercise[] = [{ id: 'l', routine_id: 'r', exercise_id: 'e', position: 0 }];
    const planned = buildWidgetSnapshots(input({ preferences, routines: [routine('r')], routineLinks: links, exercises: [{ id: 'e', name: 'Squat', metric: 'reps', custom: 0 }], showNames: true })).workout;
    expect([planned.name, planned.status, planned.count, planned.exercises]).toEqual(['Strength day', 'Planned', '1 exercise', ['Squat']]);
    expect(buildWidgetSnapshots(input({ preferences, routines: [routine('r')], restDays: [day] })).workout.status).toBe('Rest day');
    expect(buildWidgetSnapshots(input({ routines: [routine('r')], preferences: [...preferences, { key: 'training.day-overrides.v1', value: JSON.stringify([{ day, kind: 'none' }]) }] })).workout.status).toBe('No workout planned');
    // A plan pointing at a routine that does not exist and no routines at all: the create-a-routine state.
    expect(buildWidgetSnapshots(input({ preferences })).workout.status).toBe('No routines yet');
  });

  it('shows completed and active workout status from real sessions', () => {
    expect(buildWidgetSnapshots(input({ workouts: [workout('done', 1, 'completed')] })).workout.status).toBe('Completed');
    expect(buildWidgetSnapshots(input({ openWorkout: workout('open', 0, 'running') })).workout.status).toBe('In progress');
    expect(buildWidgetSnapshots(input({ openWorkout: workout('open', 0, 'paused') })).workout.status).toBe('Paused');
  });

  it('selects a permitted daily motivation card and localizes its text', () => {
    const ids = catalogIds().slice(0, 10);
    const freeIndex = hashSeed(`${owner}|${day}|widget`) % 3;
    const proIndex = hashSeed(`${owner}|${day}|widget`) % 10;
    const free = buildWidgetSnapshots(input({ deck: deck(ids), language: 'fr' })).motivation;
    const pro = buildWidgetSnapshots(input({ deck: deck(ids), language: 'ar', isPremium: true })).motivation;
    expect(free.phrase).toBe(motivationCard(ids[freeIndex])?.text.fr);
    expect(pro.phrase).toBe(motivationCard(ids[proIndex])?.text.ar);
    expect(buildWidgetSnapshots(input({ deck: deck(ids), isPremium: false })).motivation.phrase).toBe(motivationCard(ids[freeIndex])?.text.en);
    expect(pro.rtl).toBe(true);
    expect(buildWidgetSnapshots(input({ deck: deck(['removed-card', ...ids.slice(1)]) })).motivation.phrase).not.toBe('Your daily card is ready in Cubyfit');
  });

  it('changes language and theme without leaking names under default privacy', () => {
    const h = habit('private-name');
    const en = buildWidgetSnapshots(input({ habits: [h] }));
    const ar = buildWidgetSnapshots(input({ habits: [h], language: 'ar', style: 'lotus', appearance: 'abyss' }));
    expect(ar.habits.title).toBe('عادات اليوم');
    expect(ar.habits.total).toBe('١');
    expect(ar.habits.rtl).toBe(true);
    expect(ar.nutrition.theme.light.start).not.toBe(en.nutrition.theme.light.start);
    expect(ar.nutrition.theme.style).toBe('lotus');
    expect(JSON.stringify([ar.habits.small, ar.habits.medium, ar.habits.large])).not.toContain('private-name');
  });

  it('builds signed-out, hidden, unavailable and tomorrow-safe states', () => {
    for (const state of ['signedOut', 'hidden', 'unavailable'] as const) expect(neutralSnapshots(state, day).nutrition.state).toBe(state);
    expect(buildWidgetSnapshots(input({ showData: false })).habits.state).toBe('hidden');
    expect(buildWidgetSnapshots(input({ ownerId: '' })).workout.state).toBe('unavailable');
    const today = buildWidgetSnapshots(input());
    const tomorrow = staleForTomorrow(today, 'en', 'shore');
    expect(tomorrow.nutrition).toMatchObject({ state: 'stale', day: '2026-12-05', consumed: '—' });
    expect(tomorrow.habits.total).toBe('—');
    expect(nextLocalMidnight(new Date('2026-12-04T12:00:00')).getHours()).toBe(0);
  });

  it('validates bounded snapshot props and fixed deep-link destinations', () => {
    const out = buildWidgetSnapshots(input());
    expect(validateSnapshots(out)).toBe(true);
    expect(validWidgetUrl('betterday:///nutrition')).toBe(true);
    expect(validWidgetUrl('betterday:///routine-form?id=other')).toBe(false);
    expect(validWidgetUrl('betterday://oauth-callback')).toBe(false);
    expect(validateSnapshots({ ...out, workout: { ...out.workout, url: 'betterday:///routine-form?id=other' } })).toBe(false);
    expect(validateSnapshots({ ...out, nutrition: { ...out.nutrition, ratio: Number.NaN } })).toBe(false);
    expect(validateSnapshots({ ...out, habits: { ...out.habits, day: '2026-02-31' } })).toBe(false);
  });
});

describe('widget publishing gate', () => {
  it('clears cold-start snapshots without an active gate and preserves another selected account', async () => {
    const updates: string[] = [];
    const widget: TimelineWidgets['nutrition'] = { updateTimeline: () => undefined, updateSnapshot: props => updates.push((props as { state: string }).state) };
    const widgets = { nutrition: widget, habits: widget, workout: widget, motivation: widget };
    const controller = new WidgetTimelineController();
    await controller.invalidate('account-a', widgets, 'account-a');
    expect(updates).toEqual(['signedOut', 'signedOut', 'signedOut', 'signedOut']);
    controller.activate('account-b', widgets);
    await new Promise(resolve => setTimeout(resolve, 0));
    await controller.invalidate('account-a', widgets, 'account-b');
    expect(controller.gate.activeUser).toBe('account-b');
    expect(updates).toHaveLength(8); // four from B activation, none from A cleanup
  });

  it('reports native neutralization failure instead of treating it as cleared', async () => {
    const good: TimelineWidgets['nutrition'] = { updateTimeline: () => undefined, updateSnapshot: () => undefined };
    const bad: TimelineWidgets['nutrition'] = { ...good, updateSnapshot: () => { throw Error('native failure'); } };
    const controller = new WidgetTimelineController();
    await expect(controller.invalidate('account-a', { nutrition: bad, habits: good, workout: good, motivation: good }, 'account-a')).rejects.toThrow('native failure');
  });
  it('rejects a stale asynchronous read after switching accounts or deleting one', () => {
    const gate = new WidgetPublishGate();
    gate.activate('clerk-one');
    const prior = gate.epoch;
    gate.invalidate('clerk-one');
    gate.activate('clerk-two');
    expect(gate.accepts('clerk-one', 'clerk-one', prior)).toBe(false);
    expect(gate.accepts('clerk-two', 'clerk-two', gate.epoch)).toBe(true);
    expect(gate.invalidate('clerk-one')).toBe(false);
    gate.invalidate('clerk-two');
    expect(gate.accepts('clerk-two', 'clerk-two', gate.epoch)).toBe(false);
  });

  it('deduplicates unchanged props and changes when the theme or language changes', () => {
    const at = new Date('2026-12-05T00:00:05');
    const a = buildWidgetSnapshots(input());
    expect(timelineSignature('nutrition', a, at)).toBe(timelineSignature('nutrition', buildWidgetSnapshots(input()), at));
    expect(timelineSignature('nutrition', a, at)).not.toBe(timelineSignature('nutrition', buildWidgetSnapshots(input({ language: 'fr' })), at));
    expect(timelineSignature('nutrition', a, at)).not.toBe(timelineSignature('nutrition', buildWidgetSnapshots(input({ style: 'lotus' })), at));
  });

  it('writes neutral snapshots on account switch and deletion, then rejects old queued work', async () => {
    const updates: { kind: string; type: 'neutral' | 'timeline'; state: string }[] = [];
    const widget = (kind: string): TimelineWidgets['nutrition'] => ({
      updateSnapshot: props => updates.push({ kind, type: 'neutral', state: (props as { state: string }).state }),
      updateTimeline: entries => updates.push({ kind, type: 'timeline', state: (entries[0].props as { state: string }).state }),
    });
    const widgets: TimelineWidgets = { nutrition: widget('nutrition'), habits: widget('habits'), workout: widget('workout'), motivation: widget('motivation') };
    const controller = new WidgetTimelineController();
    const current = buildWidgetSnapshots(input());
    const tomorrow = staleForTomorrow(current, 'en', 'shore');
    const midnight = new Date('2026-12-05T00:00:00');
    let selected = 'clerk-one';
    controller.activate(selected, widgets);
    const oldEpoch = controller.gate.epoch;
    await controller.publish(selected, () => selected, () => day, oldEpoch, day, current, tomorrow, midnight, widgets);
    expect(updates.filter(row => row.type === 'timeline')).toHaveLength(4);
    await controller.publish(selected, () => selected, () => day, oldEpoch, day, current, tomorrow, midnight, widgets);
    expect(updates.filter(row => row.type === 'timeline')).toHaveLength(4);
    selected = 'clerk-two';
    controller.activate(selected, widgets);
    await controller.publish('clerk-one', () => selected, () => day, oldEpoch, day, current, tomorrow, midnight, widgets);
    expect(updates.filter(row => row.type === 'timeline')).toHaveLength(4);
    expect(updates.filter(row => row.type === 'neutral' && row.state === 'signedOut')).toHaveLength(8);
    await controller.invalidate('clerk-two', widgets);
    expect(updates.filter(row => row.type === 'neutral' && row.state === 'signedOut')).toHaveLength(12);
    expect(controller.gate.activeUser).toBeNull();
  });

  it('rejects a queued timeline after the calendar rolls over', async () => {
    const updates: string[] = [];
    const widget: TimelineWidgets['nutrition'] = { updateTimeline: () => { updates.push('timeline'); }, updateSnapshot: () => undefined };
    const widgets = { nutrition: widget, habits: widget, workout: widget, motivation: widget };
    const controller = new WidgetTimelineController();
    controller.activate('clerk-one', widgets);
    const current = buildWidgetSnapshots(input());
    await controller.publish('clerk-one', () => 'clerk-one', () => '2026-12-05', controller.gate.epoch, day, current, staleForTomorrow(current, 'en', 'shore'), new Date('2026-12-05T00:00:00'), widgets);
    expect(updates).toEqual([]);
  });
});
