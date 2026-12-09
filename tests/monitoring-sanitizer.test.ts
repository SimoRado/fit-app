import { describe, expect, it } from 'vitest';
import { sanitizeMonitoringEvent } from '../src/core/monitoringSanitizer';

describe('monitoring event sanitization', () => {
  it('removes synthetic credentials and fitness data before reporting', () => {
    const sensitive = 'synthetic-secret-token-and-private-workout-note';
    const event = sanitizeMonitoringEvent({
      request: { headers: { Authorization: `Bearer ${sensitive}` }, url: `https://example.test/?token=${sensitive}` },
      user: { id: 'user_synthetic', email: 'synthetic@example.test' },
      extra: { birthDate: '1990-01-01', weight: 73.4, note: sensitive },
      contexts: { workout: { note: sensitive } },
      breadcrumbs: [{ data: { nutrition: sensitive } }],
      tags: { email: sensitive },
      fingerprint: [sensitive],
      spans: [{ description: sensitive }],
      measurements: { private: sensitive },
      logentry: { formatted: sensitive },
      sdkProcessingMetadata: { private: sensitive },
      message: sensitive,
      transaction: sensitive,
      exception: { values: [{ type: 'Error', value: sensitive, mechanism: { data: sensitive }, stacktrace: { frames: [{ function: 'safeFunction', vars: { token: sensitive }, context_line: sensitive }] } }] },
    });

    expect(event.request).toBeUndefined();
    expect(event.user).toBeUndefined();
    expect(event.extra).toBeUndefined();
    expect(event.contexts).toBeUndefined();
    expect(event.breadcrumbs).toBeUndefined();
    expect(event.tags).toBeUndefined();
    expect(event.fingerprint).toBeUndefined();
    expect(event.spans).toBeUndefined();
    expect(event.measurements).toBeUndefined();
    expect(event.logentry).toBeUndefined();
    expect(event.sdkProcessingMetadata).toBeUndefined();
    expect(event.message).toBeUndefined();
    expect(event.transaction).toBeUndefined();
    expect(event.exception?.values?.[0]).toEqual({ type: 'Error', value: 'Cubyfit error', stacktrace: { frames: [{ function: 'safeFunction' }] } });
    expect(JSON.stringify(event)).not.toContain(sensitive);
  });
  it('keeps only a bounded diagnostic area tag', () => {
    const event = sanitizeMonitoringEvent({ tags: { area: 'deletion-widget', email: 'synthetic@example.test' } });
    expect(event.tags).toEqual({ area: 'deletion-widget' });
    expect(sanitizeMonitoringEvent({ tags: { area: 'user@example.test' } }).tags).toBeUndefined();
  });
});
