import React from 'react';
import { TabSkeletonCover, type TabName } from './TabSkeletons';

export type { TabName };

/**
 * The first frame of a cold tab: the destination's `TabSkeleton` in a `Page`-identical frame. The page
 * draws the very same skeleton until its initial data is read, so the hand-over never moves anything.
 */
export function TabTransitionCover({ route }: { route: TabName }) {
  return <TabSkeletonCover route={route}/>;
}
