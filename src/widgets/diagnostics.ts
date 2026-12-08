export type WidgetDiagnostic = 'initialization-failed' | 'cleanup-failed' | 'publish-failed' | 'recovered' | 'module-load-failed' | 'cleanup-unavailable' | 'snapshot-read-or-publish-failed';
const reported = new Map<string, number>();
/** Deliberately excludes exception messages and snapshot/account contents. */
export function widgetDiagnostic(kind: string, event: WidgetDiagnostic) {
  const key = `${kind}:${event}`;
  if (Date.now() - (reported.get(key) ?? -Infinity) < 60_000) return;
  reported.set(key, Date.now());
  if (typeof __DEV__ === 'undefined' || __DEV__) console.warn(`[Cubyfit widgets] ${kind}: ${event}${event === 'cleanup-unavailable' ? '; previous system snapshots may remain' : ''}`);
  else console.warn(`[Cubyfit widgets] ${event}`);
}
