import React from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SkeletonBlock, SkeletonCard, SkeletonCircle, SkeletonRow, SkeletonScreen } from './Skeleton';
import { usePalette } from './voltKit';

export type TabName = 'index' | 'workouts' | 'nutrition' | 'habits' | 'progress';

/** The first frame of a cold tab uses the same skeleton geometry as its destination. */
export function TabTransitionCover({ route }: { route: TabName }) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const title = { index: 'Today', workouts: 'Train', nutrition: 'Nutrition', habits: 'Habits', progress: 'Progress' }[route];
  return <View pointerEvents="box-only" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: p.bg, zIndex: 19 }}>
    <ScrollView scrollEnabled={false} contentContainerStyle={{ width: '100%', maxWidth: 620, alignSelf: 'center', paddingHorizontal: 18, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 100, gap: 15 }}>
      <SkeletonScreen label={`Loading ${title}`}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><SkeletonBlock width={route === 'index' ? 115 : 155} height={34} radius={12}/><SkeletonBlock width={80} height={34} radius={17}/></View>
        {route === 'index' && <><SkeletonCard style={{ gap: 14 }}><SkeletonBlock width={120} height={14}/><View style={{ flexDirection: 'row', gap: 16 }}><SkeletonBlock width={124} height={124} radius={34}/><View style={{ flex: 1, gap: 12 }}><SkeletonBlock width="55%" height={32}/><SkeletonBlock height={15}/><SkeletonBlock height={15}/><SkeletonBlock height={15}/></View></View></SkeletonCard><SkeletonRow/><View style={{ flexDirection: 'row', gap: 10 }}><SkeletonBlock width={undefined} height={132} radius={20} style={{ flex: 1 }}/><SkeletonBlock width={undefined} height={132} radius={20} style={{ flex: 1 }}/></View></>}
        {route === 'workouts' && <><SkeletonBlock width={112} height={15}/>{[0, 1, 2].map(i => <SkeletonRow key={i}/>) }<View style={{ flexDirection: 'row', gap: 8 }}><SkeletonBlock width={undefined} height={50} radius={25} style={{ flex: 1 }}/><SkeletonBlock width={undefined} height={50} radius={25} style={{ flex: 1 }}/></View><SkeletonBlock width={90} height={15}/></>}
        {route === 'nutrition' && <><View style={{ flexDirection: 'row', gap: 6 }}>{Array.from({ length: 7 }, (_, i) => <SkeletonBlock key={i} width={undefined} height={66} radius={22} style={{ flex: 1 }}/>)}</View><SkeletonCard style={{ alignItems: 'center', gap: 15 }}><SkeletonBlock width={100} height={14}/><SkeletonBlock width={Math.min(240, width - 70)} height={145} radius={70}/><View style={{ flexDirection: 'row', gap: 8 }}>{[0, 1, 2].map(i => <SkeletonBlock key={i} width={undefined} height={70} radius={20} style={{ flex: 1 }}/>)}</View></SkeletonCard>{[0, 1, 2].map(i => <SkeletonRow key={i}/>)}</>}
        {route === 'habits' && <><SkeletonBlock height={8} radius={4}/><SkeletonBlock width={105} height={15}/>{[0, 1, 2].map(i => <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 68 }}><SkeletonBlock width={46} height={11}/><SkeletonCircle size={52}/><View style={{ flex: 1, gap: 7 }}><SkeletonBlock width="58%" height={13}/><SkeletonBlock width="36%" height={10}/></View></View>)}<SkeletonBlock width={95} height={15}/>{[0, 1].map(i => <SkeletonRow key={i}/>)}</>}
        {route === 'progress' && <><SkeletonCard tone="soft" style={{ gap: 14 }}><SkeletonBlock width={90} height={17}/><View style={{ flexDirection: 'row', gap: 8 }}>{[0, 1, 2].map(i => <View key={i} style={{ flex: 1, gap: 8 }}><SkeletonBlock width="70%" height={26}/><SkeletonBlock width="50%" height={10}/></View>)}</View><SkeletonBlock height={118} radius={14}/></SkeletonCard><View style={{ flexDirection: 'row', gap: 14 }}>{[0, 1, 2, 3].map(i => <SkeletonBlock key={i} width={48} height={12}/>)}</View><SkeletonBlock width={150} height={70}/><View style={{ flexDirection: 'row', gap: 8 }}>{[0, 1, 2].map(i => <SkeletonBlock key={i} width={undefined} height={64} radius={18} style={{ flex: 1 }}/>)}</View></>}
      </SkeletonScreen>
    </ScrollView>
  </View>;
}
