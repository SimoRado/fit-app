import React from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../state/app';
import { SkeletonBlock, SkeletonCard, SkeletonCircle, SkeletonRow, SkeletonScreen, SkeletonText } from './Skeleton';
import { PageBackground } from './LotusArt';
import { spacing } from './theme';
import { usePalette } from './voltKit';

export type TabName = 'index' | 'workouts' | 'nutrition' | 'habits' | 'progress';

/** Gap between Home sections (kept equal to `HOME_SECTION_GAP` on the Home screen). */
export const HOME_SKELETON_GAP = spacing.md + 2;

/**
 * Complete first-visit placeholder for a main tab: header and body in the real page's geometry.
 *
 * The same component is drawn by the tab bar's cover (before a cold route mounts) and by the page itself
 * while its first local read runs, inside the same frame. So the cover hands over to the page without a
 * pixel moving, and the real header, cards and content then replace the whole placeholder together —
 * the real title is never shown above a placeholder.
 */
export function TabSkeleton({ route }: { route: TabName }) {
  const label = { index: "Loading today's progress", workouts: 'Loading your training', nutrition: 'Loading nutrition', habits: 'Loading habits', progress: 'Loading progress' }[route];
  return <SkeletonScreen label={label}>
    {route === 'index' ? <HomeBody/> : route === 'nutrition' ? <NutritionBody/> : route === 'workouts' ? <TrainBody/> : route === 'habits' ? <HabitsBody/> : <ProgressBody/>}
  </SkeletonScreen>;
}

/** The tab bar's cover: `TabSkeleton` inside a frame that matches `Page` (padding, max width, background). */
export function TabSkeletonCover({ route }: { route: TabName }) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const { language } = useApp();
  return <View pointerEvents="box-only" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: p.bg, zIndex: 19 }}>
    <PageBackground fade/>
    <ScrollView scrollEnabled={false} style={{ flex: 1, backgroundColor: 'transparent' }} contentContainerStyle={{ width: '100%', maxWidth: 620, alignSelf: 'center', gap: spacing.md, paddingHorizontal: spacing.screen, paddingTop: insets.top + 4, direction: language === 'ar' ? 'rtl' : 'ltr' }}>
      <TabSkeleton route={route}/>
    </ScrollView>
  </View>;
}

/** Title line height used by `Page` for tab titles. */
function useTitleLine() {
  const { language } = useApp();
  const { width } = useWindowDimensions();
  const size = language === 'ar' ? 34 : width < 360 ? 36 : 41;
  return language === 'ar' ? size + 14 : Math.round(size * 1.1);
}

/** `Page` tab header: 44 pt eyebrow row with the action circles, then the large title. */
function PageHeader({ actions, titleWidth, eyebrow = 96 }: { actions: number; titleWidth: number; eyebrow?: number }) {
  const line = useTitleLine();
  return <View>
    <View style={{ height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
      <SkeletonBlock width={eyebrow} height={10} radius={5}/>
      <View style={{ flexDirection: 'row', gap: 8 }}>{Array.from({ length: actions }, (_, index) => <SkeletonCircle key={index} size={36}/>)}</View>
    </View>
    <View style={{ height: line, justifyContent: 'center' }}><SkeletonBlock width={titleWidth} height={Math.round(line * 0.72)} radius={12}/></View>
  </View>;
}

function HomeBody() {
  const { width, fontScale } = useWindowDimensions();
  const stackDuo = width < 340 || fontScale > 1.3;
  const inner = Math.min(width, 620) - 36 - 32;
  const gap = width < 360 ? 5 : 8;
  const square = Math.max(28, Math.min(50, Math.floor((inner - gap * 6) / 7)));
  return <>
    {/* Logo, greeting and date, calendar buttons, profile */}
    <View style={{ minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <SkeletonBlock width={40} height={40} radius={12}/>
      <View style={{ flex: 1, gap: 6 }}><SkeletonBlock width={96} height={15} radius={7}/><SkeletonBlock width={124} height={10} radius={5}/></View>
      <View style={{ flexDirection: 'row', gap: 8 }}><SkeletonCircle size={36}/><SkeletonCircle size={36}/></View>
      <SkeletonCircle size={38}/>
    </View>
    <View style={{ gap: HOME_SKELETON_GAP, marginTop: 2 }}>
      {/* This week: title, weight pill, average, seven squares with day labels */}
      <SkeletonCard>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><SkeletonText size={20} width={112}/><SkeletonBlock width={116} height={34} radius={17}/></View>
        <SkeletonBlock width={92} height={40} radius={12}/>
        <SkeletonBlock width="52%" height={11} radius={6}/>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 }}>{Array.from({ length: 7 }, (_, index) => <View key={index} style={{ alignItems: 'center', gap: 6 }}>
          <SkeletonBlock width={square} height={square} radius={square * 0.3}/><SkeletonBlock width={16} height={9} radius={4}/>
        </View>)}</View>
      </SkeletonCard>
      {/* Daily progress: number, bar, legend and the nested squares */}
      <SkeletonCard>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><SkeletonText size={17} width={124}/><SkeletonBlock width={96} height={26} radius={13}/></View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={{ flex: 1, gap: 10 }}><SkeletonBlock width={110} height={40} radius={12}/><SkeletonBlock height={8} radius={4}/><SkeletonBlock width="80%" height={10} radius={5}/><SkeletonBlock width="60%" height={10} radius={5}/></View>
          <View style={{ width: 104, height: 104, alignItems: 'center', justifyContent: 'center' }}>
            {[104, 76, 48].map(size => <SkeletonBlock key={size} width={size} height={size} radius={size * 0.3} style={{ position: 'absolute', opacity: size === 104 ? 1 : 0.8 }}/>)}
          </View>
        </View>
      </SkeletonCard>
      {/* Workout and Habits */}
      <View style={{ flexDirection: stackDuo ? 'column' : 'row', gap: HOME_SKELETON_GAP - 2 }}>
        {[0, 1].map(card => <SkeletonCard key={card} style={{ flex: 1, minHeight: 148, padding: 16 }}>
          <SkeletonBlock width="50%" height={13} radius={7}/>
          <View style={{ marginTop: 'auto', gap: 7 }}><SkeletonBlock width="70%" height={18} radius={8}/><SkeletonBlock width="80%" height={10} radius={5}/></View>
        </SkeletonCard>)}
      </View>
      {/* Nutrition summary: headline, segmented bar, legend */}
      <CalorieCardSkeleton heading={19}/>
      {/* Motivation and habit preview */}
      <SkeletonBlock height={58} radius={29}/>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}><SkeletonBlock width={110} height={16} radius={8}/><SkeletonBlock width={36} height={13} radius={6}/></View>
      <SkeletonBlock height={64} radius={22}/>
    </View>
  </>;
}

function CalorieCardSkeleton({ heading }: { heading: number }) {
  return <SkeletonCard style={{ gap: 0 }}>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}><SkeletonText size={heading} width={110}/><SkeletonBlock width={72} height={11} radius={6}/></View>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}><SkeletonBlock width={150} height={40} radius={10}/><View style={{ flexDirection: 'row', gap: 18 }}><SkeletonBlock width={48} height={30} radius={8}/><SkeletonBlock width={48} height={30} radius={8}/></View></View>
    <SkeletonBlock height={14} radius={7} style={{ marginTop: 14 }}/>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 10, marginTop: 14 }}>{[0, 1, 2, 3].map(index => <View key={index} style={{ width: '50%', flexDirection: 'row', alignItems: 'center', gap: 8 }}><SkeletonBlock width={12} height={12} radius={3}/><SkeletonBlock width={88} height={11} radius={6}/></View>)}</View>
  </SkeletonCard>;
}

function NutritionBody() {
  return <>
    <PageHeader actions={3} titleWidth={190} eyebrow={54}/>
    <View style={{ gap: 22 }}>
      <CalorieCardSkeleton heading={19}/>
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><SkeletonBlock width={88} height={18} radius={8}/><SkeletonBlock width={56} height={13} radius={6}/></View>
        <SkeletonCard style={{ paddingVertical: 6, gap: 0 }}>{[0, 1, 2].map(index => <View key={index} style={{ gap: 8, paddingVertical: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><SkeletonBlock width={10} height={10} radius={3}/><SkeletonBlock width={70} height={13} radius={7}/><View style={{ flex: 1 }}/><SkeletonBlock width={82} height={13} radius={7}/></View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}><SkeletonBlock width={undefined} height={8} radius={4} style={{ flex: 1 }}/><SkeletonBlock width={64} height={11} radius={6}/></View>
        </View>)}</SkeletonCard>
      </View>
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><SkeletonBlock width={80} height={18} radius={8}/><SkeletonBlock width={52} height={11} radius={6}/></View>
        <SkeletonCard style={{ padding: 0, gap: 0 }}>{[0, 1, 2, 3].map(index => <View key={index} style={{ paddingHorizontal: 16, paddingVertical: 14, gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><SkeletonBlock width={10} height={10} radius={3}/><SkeletonBlock width={90} height={14} radius={7}/><View style={{ flex: 1 }}/><SkeletonBlock width={36} height={36} radius={12}/></View>
          <SkeletonBlock height={44} radius={14}/>
        </View>)}</SkeletonCard>
      </View>
    </View>
  </>;
}

function TrainBody() {
  return <>
    <PageHeader actions={3} titleWidth={120} eyebrow={130}/>
    <SkeletonBlock width={112} height={15} radius={8} style={{ marginTop: 6 }}/>
    <View style={{ gap: 8 }}>{[0, 1, 2].map(index => <SkeletonCard key={index} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 12, minHeight: 64 }}>
      <SkeletonBlock width={40} height={40} radius={13}/>
      <View style={{ flex: 1, gap: 7 }}><SkeletonBlock width="48%" height={13} radius={6}/><SkeletonBlock width="70%" height={10} radius={5}/></View>
      <SkeletonBlock width={34} height={34} radius={17}/><SkeletonBlock width={44} height={44} radius={22}/>
    </SkeletonCard>)}</View>
    <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}><SkeletonBlock width={undefined} height={50} radius={25} style={{ flex: 1 }}/><SkeletonBlock width={undefined} height={50} radius={25} style={{ flex: 1 }}/></View>
    <SkeletonBlock width={80} height={15} radius={8} style={{ marginTop: 6 }}/>
    <View style={{ flexDirection: 'row', gap: 8 }}>{[0, 1, 2].map(index => <SkeletonBlock key={index} width={undefined} height={64} radius={18} style={{ flex: 1 }}/>)}</View>
  </>;
}

function HabitsBody() {
  const row = (key: number) => <View key={key} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 }}>
    <SkeletonBlock width={46} height={11} radius={6}/>
    <SkeletonCircle size={52}/>
    <View style={{ flex: 1, gap: 7 }}><SkeletonBlock width="58%" height={13} radius={7}/><SkeletonBlock width="36%" height={10} radius={5}/></View>
    <SkeletonBlock width={20} height={20} radius={10}/>
  </View>;
  return <>
    {/* Habits draws its own header: eyebrow row (two calendar buttons + new habit) and a 45 pt title. */}
    <View style={{ height: 44, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <SkeletonBlock width={120} height={10} radius={5}/><View style={{ flex: 1 }}/>
      {[0, 1, 2].map(index => <SkeletonCircle key={index} size={36}/>)}
    </View>
    <View style={{ height: 45, justifyContent: 'center' }}><SkeletonBlock width={140} height={32} radius={12}/></View>
    <SkeletonBlock height={8} radius={4}/>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}><SkeletonBlock width={92} height={15} radius={8}/><SkeletonBlock width={70} height={11} radius={6}/></View>
    <View>{[0, 1, 2].map(row)}</View>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}><SkeletonBlock width={84} height={15} radius={8}/><SkeletonBlock width={110} height={11} radius={6}/></View>
    <View>{[3, 4].map(row)}</View>
  </>;
}

function ProgressBody() {
  return <>
    <PageHeader actions={0} titleWidth={170} eyebrow={80}/>
    <SkeletonCard tone="soft" style={{ marginTop: 4, paddingTop: 20, paddingHorizontal: 18, paddingBottom: 14, gap: 14 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><SkeletonBlock width={78} height={17} radius={8}/><SkeletonBlock width={32} height={32} radius={16}/></View>
      <View style={{ flexDirection: 'row', gap: 8 }}>{[0, 1, 2].map(index => <View key={index} style={{ flex: 1, gap: 8 }}><SkeletonBlock width="70%" height={26} radius={8}/><SkeletonBlock width="50%" height={10} radius={5}/></View>)}</View>
      <View style={{ flexDirection: 'row', gap: 18, marginTop: 4 }}>{[0, 1, 2].map(index => <SkeletonBlock key={index} width={40} height={12} radius={6}/>)}</View>
      <SkeletonBlock height={118} radius={14}/>
    </SkeletonCard>
    <View style={{ flexDirection: 'row', justifyContent: 'space-around', marginTop: 6 }}>{[0, 1, 2, 3].map(index => <SkeletonBlock key={index} width={48} height={12} radius={6}/>)}</View>
    <View style={{ alignItems: 'center' }}><SkeletonBlock width={150} height={13} radius={7}/></View>
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 14, marginTop: 6 }}><SkeletonBlock width={110} height={70} radius={14}/><View style={{ flex: 1, gap: 8, paddingBottom: 6 }}><SkeletonBlock width="70%" height={11} radius={6}/><SkeletonBlock width="45%" height={11} radius={6}/></View></View>
    <View style={{ flexDirection: 'row', gap: 8 }}>{[0, 1, 2].map(index => <SkeletonBlock key={index} width={undefined} height={64} radius={18} style={{ flex: 1 }}/>)}</View>
    <View style={{ flexDirection: 'row', gap: 8, height: 150, alignItems: 'flex-end', marginTop: 14 }}>{[0.45, 0.7, 0.35, 0.8, 0.55, 0.25, 0.6].map((value, index) => <SkeletonBlock key={index} width={undefined} height={`${value * 100}%`} radius={7} style={{ flex: 1, maxWidth: 30 }}/>)}</View>
    <SkeletonBlock width={90} height={15} radius={8} style={{ marginTop: 8 }}/>
    <View style={{ gap: 8 }}>{[0, 1].map(index => <SkeletonRow key={index}/>)}</View>
  </>;
}
