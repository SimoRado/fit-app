/** expo-widgets 58 stores props in UserDefaults, which accepts property lists, not JSON null. */
export function widgetStorageProps<T extends object>(props: T): T {
  const ancestors = new Set<object>();
  const visit = (value: unknown): unknown => {
    if (typeof value === 'string' || typeof value === 'boolean') return value;
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (value === null || value === undefined) return undefined;
    if (typeof value !== 'object' || Object.getPrototypeOf(value) !== Object.prototype && !Array.isArray(value)) throw Error('Invalid widget storage value');
    if (ancestors.has(value)) throw Error('Cyclic widget storage value');
    ancestors.add(value);
    const result = Array.isArray(value)
      ? value.filter(item => item != null).map(visit)
      : Object.fromEntries(Object.entries(value).filter(([, item]) => item != null).map(([key, item]) => [key, visit(item)]));
    ancestors.delete(value);
    return result;
  };
  return visit(props) as T;
}
