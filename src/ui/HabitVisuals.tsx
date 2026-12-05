import React from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './LocalizedText';
import { HABIT_ICONS, isHabitIconId } from '../core/habitDesign';

/** Stable icon id → Ionicons glyph; legacy emoji/text icons render as text. */
export function HabitGlyph({ icon, size, color, filled = false }: { icon: string; size: number; color: string; filled?: boolean }) {
  if (isHabitIconId(icon)) return <Ionicons name={filled ? HABIT_ICONS[icon].filled : HABIT_ICONS[icon].outline} size={size} color={color}/>;
  return <Text style={{ fontSize: size * 0.95, color }}>{icon || '•'}</Text>;
}

export { groupColors } from './habitGroupColors';
