import { expect, it } from 'vitest';
import { store, updateSentryRouter } from '../src/core/sentryRouterCompat';

it('supplies the actual public navigation ref and current route without private params', () => {
  const ref = { current: {} };
  updateSentryRouter(ref, '/habits', ['(tabs)', 'habits']);
  expect(store.navigationRef).toBe(ref);
  expect(store.getRouteInfo()).toEqual({ pathname: '/habits', pathnameWithParams: '/habits', segments: ['(tabs)', 'habits'], params: {} });
});
