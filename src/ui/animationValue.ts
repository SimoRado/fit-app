import { Platform } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';
import { isUIRuntime } from 'react-native-worklets';

const web = Platform.OS === 'web';
/**
 * Reanimated 4.7.1 PropsFilter calls style updaters again while React renders a native view.
 * That pass uses plain React inputs; only the UI mapper reads the live shared value.
 * Web has a JS animation runtime and retains Reanimated's normal behavior.
 */
export function animationValue<T>(shared: Pick<SharedValue<T>, 'value'>, initial: T): T {
  'worklet';
  return isUIRuntime() || web ? shared.value : initial;
}
