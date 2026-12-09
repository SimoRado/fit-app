type MonitoringEvent = {
  request?: unknown;
  user?: unknown;
  extra?: unknown;
  contexts?: unknown;
  breadcrumbs?: unknown;
  tags?: unknown;
  fingerprint?: unknown;
  spans?: unknown;
  measurements?: unknown;
  logentry?: unknown;
  sdkProcessingMetadata?: unknown;
  message?: unknown;
  transaction?: unknown;
  exception?: { values?: { type?: string; value?: string; mechanism?: unknown; stacktrace?: { frames?: { vars?: unknown; context_line?: unknown; pre_context?: unknown; post_context?: unknown }[] } }[] };
};

/** Remove request, identity, and exception details before a diagnostic leaves the device. */
export function sanitizeMonitoringEvent<T extends MonitoringEvent>(event: T): T {
  delete event.request;
  delete event.user;
  delete event.extra;
  delete event.contexts;
  delete event.breadcrumbs;
  const area = event.tags && typeof event.tags === 'object' && 'area' in event.tags ? (event.tags as { area?: unknown }).area : undefined;
  if (typeof area === 'string' && /^[a-z0-9-]{1,64}$/.test(area)) event.tags = { area };
  else delete event.tags;
  delete event.fingerprint;
  delete event.spans;
  delete event.measurements;
  delete event.logentry;
  delete event.sdkProcessingMetadata;
  event.message = undefined;
  event.transaction = undefined;
  for (const exception of event.exception?.values ?? []) {
    exception.value = 'Cubyfit error';
    exception.type = 'Error';
    delete exception.mechanism;
    for (const frame of exception.stacktrace?.frames ?? []) {
      delete frame.vars;
      delete frame.context_line;
      delete frame.pre_context;
      delete frame.post_context;
    }
  }
  return event;
}
