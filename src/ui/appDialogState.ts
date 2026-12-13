import type { ComponentProps } from 'react';
import type { Ionicons } from '@expo/vector-icons';

export type DialogAction = { label: string; onPress?: (input: string) => void | Promise<void>; tone?: 'primary' | 'secondary' | 'destructive'; disabled?: boolean };
export type DialogOptions = {
  title: string;
  message?: string;
  icon?: ComponentProps<typeof Ionicons>['name'];
  variant?: 'info' | 'warning' | 'error' | 'success' | 'destructive';
  actions?: DialogAction[];
  input?: { label: string; value?: string; placeholder?: string; secure?: boolean };
  dismissible?: boolean;
};
export type DialogEntry = DialogOptions & { id: number };

let current: DialogEntry | null = null;
let nextId = 0;
const listeners = new Set<(dialog: DialogEntry | null) => void>();
const running = new Set<number>();
function publish() { for (const listener of listeners) listener(current); }

/** A single dialog at a time; a newer error replaces the dialog whose action produced it. */
export function showAppDialog(options: DialogOptions) {
  current = { ...options, id: ++nextId };
  publish();
  return current.id;
}
export function dismissAppDialog(id?: number) {
  if (!current || id !== undefined && current.id !== id) return;
  current = null;
  publish();
}
export function subscribeAppDialog(listener: (dialog: DialogEntry | null) => void) {
  listeners.add(listener);
  listener(current);
  return () => { listeners.delete(listener); };
}

/** Synchronous lock before awaiting a callback prevents double confirmation taps. */
export async function runAppDialogAction(id: number, action: DialogAction, input: string): Promise<boolean> {
  if (current?.id !== id || running.has(id) || action.disabled) return false;
  running.add(id);
  try {
    await action.onPress?.(input);
    dismissAppDialog(id);
    return true;
  } finally {
    running.delete(id);
  }
}
