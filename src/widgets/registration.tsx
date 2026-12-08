import { Text } from '@expo/ui/swift-ui';
import { containerBackground, padding } from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import type { TimelineWidget } from './publishGate';
import { widgetStorageProps } from './storageProps';
import { widgetDiagnostic } from './diagnostics';

const RecoveryView = () => {
  'widget';
  return <Text modifiers={[containerBackground('#17203A', 'widget'), padding({ all: 12 })]}>Open Cubyfit to refresh</Text>;
};

/** Last-resort neutralization when a layout module itself cannot be imported. */
export function neutralWidget(name: string): TimelineWidget {
  let recovery: TimelineWidget | undefined;
  return {
    updateTimeline: () => { throw Error('Widget layout unavailable'); },
    updateSnapshot: neutral => {
      try {
        recovery ??= createWidget(name, RecoveryView);
        recovery.updateSnapshot(widgetStorageProps(neutral));
      } catch (error) { widgetDiagnostic(name, 'cleanup-unavailable'); throw error; }
    },
  };
}

/**
 * Retains layout + props after a constructor failure instead of poisoning Metro's module cache.
 * The official layout-registry bundler still sees the createWidget call on import.
 */
export function defineWidget<Props extends object>(name: string, layout: (props: Props, environment: WidgetEnvironment) => React.JSX.Element, props: Props): TimelineWidget & { retry: () => void } {
  let widget: ReturnType<typeof createWidget<Props>> | undefined;
  let recovery: TimelineWidget | undefined;
  let attempts = 0;
  let lastAttempt = -Infinity;
  const initialize = () => {
    if (widget || attempts >= 3 || Date.now() - lastAttempt < 60_000) return;
    attempts++; lastAttempt = Date.now();
    try {
      if (typeof (layout as unknown) !== 'string') throw Error('Widget layout must be Babel-transformed');
      widget = createWidget(name, layout, widgetStorageProps(props));
      recovery = undefined;
      if (attempts > 1) widgetDiagnostic(name, 'recovered');
    } catch { widgetDiagnostic(name, 'initialization-failed'); }
  };
  const clear = (neutral: object) => {
    try {
      // A failed original constructor must not leave a previous account's layout/timeline active.
      recovery ??= createWidget(name, RecoveryView);
      recovery.updateSnapshot(widgetStorageProps(neutral));
    } catch (error) { widgetDiagnostic(name, 'cleanup-failed'); throw error; }
  };
  initialize();
  return {
    retry: initialize,
    updateSnapshot: neutral => {
      if (!widget) { clear(neutral); return; }
      try { widget.updateSnapshot(widgetStorageProps(neutral) as Props); }
      catch { widgetDiagnostic(name, 'cleanup-failed'); clear(neutral); }
    },
    updateTimeline: entries => {
      if (!widget) throw Error('Widget initialization unavailable'); // do not mark an unpublished signature as delivered
      try { widget.updateTimeline(entries.map(entry => ({ ...entry, props: widgetStorageProps(entry.props) as Props }))); }
      catch (error) { widgetDiagnostic(name, 'publish-failed'); throw error; }
    },
  };
}
