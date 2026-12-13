/** The visible order of the primary tabs, independent of their translated labels. */
export const tabOrder = ['index', 'workouts', 'nutrition', 'habits', 'progress'] as const;
export type PrimaryTab = typeof tabOrder[number];

export function tabEntranceOffset(from: string, to: string, rtl: boolean, reducedMotion = false): number {
  if (reducedMotion) return 0;
  const previous = tabOrder.indexOf(from as PrimaryTab);
  const destination = tabOrder.indexOf(to as PrimaryTab);
  if (previous < 0 || destination < 0 || previous === destination) return 0;
  return (destination > previous ? 22 : -22) * (rtl ? -1 : 1);
}

type Intent = { destination: string; offset: number };
let intent: Intent | null = null;

/** A tab press records only its destination; mounted pages do not subscribe or rerender. */
export function setTabTransition(destination: string, offset: number) {
  intent = offset ? { destination, offset } : null;
}

export function takeTabTransition(destination: string): number {
  if (intent?.destination !== destination) return 0;
  const offset = intent.offset;
  intent = null;
  return offset;
}
