import React, { createContext, useContext } from 'react';
import { useFonts } from 'expo-font';
import { fonts } from './theme';

const FontContext = createContext(false);
export function AppFonts({ children }: { children: React.ReactNode }) {
  const [loaded, error] = useFonts({
    [fonts.display]: require('../../assets/fonts/BricolageGrotesque-700.ttf'),
    [fonts.displayHeavy]: require('../../assets/fonts/BricolageGrotesque-800.ttf'),
    [fonts.body]: require('../../assets/fonts/Figtree-400.ttf'),
    [fonts.medium]: require('../../assets/fonts/Figtree-500.ttf'),
    [fonts.semibold]: require('../../assets/fonts/Figtree-600.ttf'),
    [fonts.bold]: require('../../assets/fonts/Figtree-700.ttf'),
    [fonts.arabic]: require('../../assets/fonts/IBMPlexSansArabic-Regular.ttf'),
    [fonts.arabicBold]: require('../../assets/fonts/IBMPlexSansArabic-Bold.ttf'),
  });
  // Auth routes mount first. Rendering them before their runtime font map is
  // ready causes an obvious system-font first frame on iOS. An error still
  // permits the app to render with a fallback rather than hanging indefinitely.
  const ready = loaded || Boolean(error);
  return <FontContext.Provider value={loaded}>{ready ? children : null}</FontContext.Provider>;
}
export const useAppFonts = () => useContext(FontContext);
