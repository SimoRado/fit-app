/** SDK 58 removed router-store. This adapter is populated only through public Router hooks. */
type RouteInfo = { segments: string[]; pathname: string; pathnameWithParams: string; params: Record<string, never> };
let info: RouteInfo | undefined;
export const store = {
  navigationRef: undefined as { current: unknown } | undefined,
  getRouteInfo: () => info,
};
export function updateSentryRouter(ref: { current: unknown }, pathname: string, segments: readonly string[]) {
  store.navigationRef = ref;
  // Never include query parameters (auth callback codes and fitness identifiers can be private).
  info = { segments: [...segments], pathname, pathnameWithParams: pathname, params: {} };
}
