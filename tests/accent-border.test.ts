import { describe, expect, it } from 'vitest';
import { getAppearancePalette } from '../src/ui/theme';

describe('filled accent control borders', () => {
  it.each([
    ['volt', 'shore', '#172575', '#172575', '#A9C500'],
    ['volt', 'abyss', '#A9C500', '#78A9D9', '#A9C500'],
    ['lotus', 'shore', '#6825C1', '#6825C1', '#BC50C1'],
    ['lotus', 'abyss', '#BC50C1', '#C879CD', '#BC50C1'],
  ] as const)('%s %s keeps theme-specific subtle edges', (style, appearance, button, chip, bright) => {
    const palette = getAppearancePalette(appearance, style);
    expect(palette.accentButtonBorder).toBe(button);
    expect(palette.accentChipBorder).toBe(chip);
    expect(palette.brightButtonBorder).toBe(bright);
    expect(button).not.toBe(palette.g1);
  });
});
