/**
 * Development-only performance markers. They log durations (never data) in a dev client and are
 * compiled to no-ops in release builds, so they add no production logging.
 */
const isDev = () => typeof __DEV__ !== 'undefined' && __DEV__;

/** Explicit opt-in: routine development-client use must not flood Metro logs. */
export const performanceDiagnosticsEnabled = () => isDev() && process.env.EXPO_PUBLIC_CUBYFIT_PERF_LOGGING === 'true';
export const interactionDiagnosticsEnabled = () => isDev() && process.env.EXPO_PUBLIC_CUBYFIT_INTERACTION_LOGGING === 'true';

export const perfNow = () => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now());

/** Logs `[perf] label: 123 ms` in development when the operation took at least `minMs`. */
export function perfMark(label: string, startedAt: number, minMs = 0) {
  if (!performanceDiagnosticsEnabled()) return;
  const elapsed = perfNow() - startedAt;
  if (elapsed >= minMs) console.info(`[perf] ${label}: ${Math.round(elapsed)} ms`);
}

let tabPress: { route: string; at: number } | null = null;
let interactionSequence = 0;
export type InteractionTrace = string;

/** Development-only interaction trace; labels controls/phases but never user content or IDs. */
export function startInteraction(area: string, control: string): InteractionTrace | null {
  if (!interactionDiagnosticsEnabled()) return null;
  const operation = `${area}-${++interactionSequence}`;
  console.info('[Cubyfit interaction]', { operation, area, control, phase: 'press-in' });
  return operation;
}
export function markInteraction(operation: InteractionTrace | null | undefined, phase: string) {
  if (!operation || !interactionDiagnosticsEnabled()) return;
  console.info('[Cubyfit interaction]', { operation, phase });
}
/** Development only: remembers when a bottom-navigation destination was tapped. */
export function markTabPress(route: string) { if (performanceDiagnosticsEnabled()) tabPress = { route, at: perfNow() }; }
/** Development only: logs `[perf] tab <route> <phase>: N ms` measured from the last tap on that tab. */
export function markTabPhase(route: string, phase: string) {
  if (!performanceDiagnosticsEnabled() || !tabPress || tabPress.route !== route) return;
  perfMark(`tab ${route} ${phase}`, tabPress.at);
}

/** Wraps an async operation with a development-only duration marker. */
export async function timed<T>(label: string, operation: () => Promise<T>, minMs = 0): Promise<T> {
  const startedAt = perfNow();
  try { return await operation(); }
  finally { perfMark(label, startedAt, minMs); }
}
