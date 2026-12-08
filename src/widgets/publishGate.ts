import { neutralSnapshots, widgetKinds, type WidgetKind, type WidgetSnapshots } from './model';

export type TimelineWidget = { updateTimeline: (entries: { date: Date; props: object }[]) => void; updateSnapshot: (props: object) => void };
export type TimelineWidgets = Record<WidgetKind, TimelineWidget>;

/** A generation token makes reads begun under an old account unable to publish. */
export class WidgetPublishGate {
  private user: string | null = null;
  private generation = 0;

  get activeUser() { return this.user; }
  get epoch() { return this.generation; }

  activate(user: string) {
    if (this.user === user) return false;
    this.invalidate();
    this.user = user;
    return true;
  }

  invalidate(expectedUser?: string) {
    if (expectedUser && this.user !== expectedUser) return false;
    this.generation++;
    this.user = null;
    return true;
  }

  accepts(user: string, selectedAccount: string | null, epoch: number) {
    return this.user === user && selectedAccount === user && epoch === this.generation;
  }
}

/** Stable per-kind signature. A changed theme or translation produces a new native timeline. */
export function timelineSignature(kind: WidgetKind, snapshots: WidgetSnapshots, nextEntry: Date) {
  return `${JSON.stringify(snapshots[kind])}|${nextEntry.toISOString()}`;
}

/** Serializes account cleanup and native updates, then rechecks identity at the last possible moment. */
export class WidgetTimelineController {
  readonly gate = new WidgetPublishGate();
  private writes: Promise<void> = Promise.resolve();
  private published = new Map<WidgetKind, string>();

  private queue(task: () => void) {
    this.writes = this.writes.catch(() => undefined).then(task);
    return this.writes;
  }

  invalidate(expectedUser: string | undefined, widgets: TimelineWidgets | null, selectedAccount?: string | null) {
    // A cold startup has no active gate, but iOS can still display yesterday's snapshots.
    // An account-specific cleanup must never erase a different selected account's widgets.
    if (expectedUser && this.gate.activeUser !== null && this.gate.activeUser !== expectedUser) return Promise.resolve();
    if (expectedUser && selectedAccount && selectedAccount !== expectedUser) return Promise.resolve();
    this.gate.invalidate();
    this.published.clear();
    if (!widgets) return Promise.resolve();
    const neutral = neutralSnapshots('signedOut');
    return this.queue(() => {
      let failure: unknown;
      for (const kind of widgetKinds) {
        try { widgets[kind].updateSnapshot(neutral[kind]); }
        catch (error) { failure ??= error; }
      }
      if (failure) throw failure;
    });
  }

  activate(user: string, widgets: TimelineWidgets | null) {
    if (this.gate.activeUser === user) return Promise.resolve();
    const cleanup = this.invalidate(undefined, widgets);
    this.gate.activate(user);
    return cleanup;
  }

  publish(user: string, selectedAccount: () => string | null, currentDay: () => string, epoch: number, today: string, current: WidgetSnapshots, tomorrow: WidgetSnapshots, midnight: Date, widgets: TimelineWidgets) {
    return this.queue(() => {
      if (!this.gate.accepts(user, selectedAccount(), epoch) || currentDay() !== today || current.nutrition.day !== today) return;
      let failure: unknown;
      for (const kind of widgetKinds) {
        const signature = timelineSignature(kind, current, midnight);
        if (this.published.get(kind) === signature) continue;
        try {
          widgets[kind].updateTimeline([{ date: new Date(), props: current[kind] }, { date: midnight, props: tomorrow[kind] }]);
          this.published.set(kind, signature);
        } catch (error) { failure ??= error; }
      }
      if (failure) throw failure;
    });
  }
}
