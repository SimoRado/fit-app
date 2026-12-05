import type { WidgetTheme } from './widgetDesign';

/**
 * Volt theme literal for each widget's `initialProps` (the gallery placeholder before the app first
 * publishes). Kept as a plain literal because initial layouts are bundled without app modules;
 * `tests/widget-design.test.ts` checks it still equals `widgetTheme('volt', 'shore')`.
 */
export const initialWidgetTheme: WidgetTheme = {
  style: 'volt',
  appDark: false,
  light: {
    start: '#CCE4FF',
    mid: '#F5FAFF',
    end: '#FFFFFF',
    dot: '#1D2E8F26',
    fg: '#0B1446',
    muted: '#4A5679',
    accent: '#1D2E8F',
    onAccent: '#FFFFFF',
    track: '#D4E0F1',
    chip: '#DFFF1F',
    chipInk: '#0B1446',
    protein: '#1D2E8F',
    carbs: '#9CCBFF',
    fat: '#DFFF1F',
    kcalStart: '#1D2E8F',
    kcalEnd: '#1D2E8F',
    plus: '#DFFF1F',
    plusInk: '#0B1446',
    wStart: '#1D2E8F',
    wEnd: '#0B1446',
    wFg: '#FFFFFF',
    wMuted: '#C9E3FF',
    wAccent: '#DFFF1F',
    wOnAccent: '#0B1446',
    wTrack: '#FFFFFF33',
    wLine: '#FFFFFF38',
    mAccent: '#DFFF1F',
    groups: {
      Body: {
        solid: '#9CCBFF',
        ink: '#0B1446',
        soft: '#EAF3FF',
        softInk: '#5E7FAE'
      },
      Mind: {
        solid: '#DFFF1F',
        ink: '#0B1446',
        soft: '#F4FBD2',
        softInk: '#7C8A2E'
      },
      Routine: {
        solid: '#1D2E8F',
        ink: '#FFFFFF',
        soft: '#E7ECF8',
        softInk: '#55618A'
      }
    }
  },
  dark: {
    start: '#2E3D64',
    mid: '#1A2549',
    end: '#121A3D',
    dot: '#9CCBFF29',
    fg: '#EEF6FF',
    muted: '#A9B3DA',
    accent: '#DFFF1F',
    onAccent: '#0B1446',
    track: '#28316B',
    chip: '#FFFFFF1F',
    chipInk: '#EEF6FF',
    protein: '#DFFF1F',
    carbs: '#9CCBFF',
    fat: '#C9E3FF',
    kcalStart: '#DFFF1F',
    kcalEnd: '#DFFF1F',
    plus: '#DFFF1F',
    plusInk: '#0B1446',
    wStart: '#141A2E',
    wEnd: '#000000',
    wFg: '#FFFFFF',
    wMuted: '#9CCBFF',
    wAccent: '#DFFF1F',
    wOnAccent: '#0B1446',
    wTrack: '#FFFFFF1F',
    wLine: '#FFFFFF24',
    mAccent: '#DFFF1F',
    groups: {
      Body: {
        solid: '#9CCBFF',
        ink: '#0B1446',
        soft: '#262752',
        softInk: '#B98AF0C7'
      },
      Mind: {
        solid: '#DFFF1F',
        ink: '#0B1446',
        soft: '#27224E',
        softInk: '#E26EE5B8'
      },
      Routine: {
        solid: '#EEF6FF',
        ink: '#0B1446',
        soft: '#242C4D',
        softInk: '#EEF6FFA8'
      }
    }
  }
};
