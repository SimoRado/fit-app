import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(path, 'utf8');

describe('root layout configuration (audit fix)', () => {
  const layout = read('src/app/_layout.tsx');
  it('never throws from module scope, so Expo Router can always load the root route', () => {
    const moduleScope = layout.slice(0, layout.indexOf('function configurationError'));
    expect(moduleScope).not.toMatch(/^if \(.*\) throw /m);
    expect(layout).toContain('const configError = configurationError();');
  });
  it('keeps every fail-closed check with its message', () => {
    for (const message of ['Missing Clerk or Convex configuration', 'Production builds require a live Clerk publishable key',
      'Production builds must use the existing Cubyfit production Convex deployment', 'Cubyfit internal builds must use the development Convex deployment']) {
      expect(layout).toContain(message);
    }
    expect(layout).toContain('validateCubyfitAuthConfiguration(convexUrl, publishableKey);');
  });
  it('creates no Clerk or Convex client when the configuration is invalid', () => {
    expect(layout).toContain('const convex = configError ? null : new ConvexReactClient(');
    expect(layout).toContain('const deletionCompletionClient = configError ? null : new ConvexHttpClient(');
    const root = layout.slice(layout.indexOf('export default function Root()'));
    expect(root.indexOf('return <ConfigurationError')).toBeLessThan(root.indexOf('<ClerkProvider'));
  });
  it('still exports the Sentry-wrapped error boundary', () => {
    expect(layout).toContain('export const ErrorBoundary = Sentry.wrapExpoRouterErrorBoundary(RenderError);');
  });
});

describe('dead code removal (audit)', () => {
  it('removed the unreachable catalog manager sheet', () => {
    expect(existsSync('src/ui/CatalogManagerSheet.tsx')).toBe(false);
  });
  it('kept the remote catalog data path for an owner decision', () => {
    const food = read('src/data/foodCatalog.ts');
    for (const name of ['installFullCatalog', 'fetchCatalogManifest', 'removeFullCatalog']) expect(food).toContain(`function ${name}(`);
  });
});
