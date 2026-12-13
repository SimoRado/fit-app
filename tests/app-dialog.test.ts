import { afterEach, describe, expect, it, vi } from 'vitest';
import { dismissAppDialog, runAppDialogAction, showAppDialog, subscribeAppDialog } from '../src/ui/appDialogState';

afterEach(() => dismissAppDialog());

describe('application dialog controller', () => {
  it('shows one dialog, replaces it, and ignores a stale dismissal', () => {
    const seen: (string | null)[] = [];
    const unsubscribe = subscribeAppDialog(dialog => seen.push(dialog?.title ?? null));
    const first = showAppDialog({ title: 'First' });
    const second = showAppDialog({ title: 'Second' });
    dismissAppDialog(first);
    expect(seen.at(-1)).toBe('Second');
    dismissAppDialog(second);
    expect(seen).toEqual([null, 'First', 'Second', null]);
    unsubscribe();
  });

  it('runs a destructive confirmation once across rapid taps and accepts input', async () => {
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    const onPress = vi.fn(async (_input: string) => { await pending; });
    const id = showAppDialog({ title: 'Delete', variant: 'destructive' });
    const first = runAppDialogAction(id, { label: 'Delete', tone: 'destructive', onPress }, 'DELETE');
    expect(await runAppDialogAction(id, { label: 'Delete', onPress }, 'DELETE')).toBe(false);
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onPress).toHaveBeenCalledWith('DELETE');
    release();
    expect(await first).toBe(true);
    expect(await runAppDialogAction(id, { label: 'Delete', onPress }, 'DELETE')).toBe(false);
  });

  it('never runs a disabled action or an action after cancellation', async () => {
    const onPress = vi.fn();
    const id = showAppDialog({ title: 'Confirm' });
    expect(await runAppDialogAction(id, { label: 'Continue', disabled: true, onPress }, '')).toBe(false);
    dismissAppDialog(id);
    expect(await runAppDialogAction(id, { label: 'Continue', onPress }, '')).toBe(false);
    expect(onPress).not.toHaveBeenCalled();
  });
});
