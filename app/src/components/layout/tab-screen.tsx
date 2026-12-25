// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import BackToTopButton, { withBackToTopClearance } from "@/components/layout/back-to-top-button";
import { ScreenTitleContext } from "@/components/layout/screen-title-context";
import { useBackToTop } from "@/hooks/useBackToTop";
import { useTabPressToTop } from "@/hooks/useTabPressToTop";
import { type ComponentRef, type ReactNode, type Ref, useCallback, useImperativeHandle, useRef } from "react";
import {
  AccessibilityInfo,
  FlatList,
  type FlatListProps,
  type ListRenderItem,
  ScrollView,
  type ScrollViewProps,
  StyleSheet,
  type Text,
  View,
} from "react-native";
import { useTheme } from "react-native-paper";
import { useReducedMotion } from "react-native-reanimated";

export interface TabScreenHandle {
  scrollToTop: (animated?: boolean) => void;
  scrollIntoView: (target: ComponentRef<typeof View> | null) => void;
}

interface CommonProps {
  ref?: Ref<TabScreenHandle>;
  // keep-comment: stays at the top while the content scrolls, e.g. ScreenHeader
  header?: ReactNode;
}

interface ContentProps extends CommonProps, Omit<ScrollViewProps, "ref"> {
  data?: undefined;
  renderItem?: undefined;
}

// keep-comment: a long list passes its rows, since a FlatList among the children would draw them all at once
interface ListProps<T> extends CommonProps, Omit<FlatListProps<T>, "ref" | "children" | "renderItem"> {
  children?: undefined;
  renderItem: ListRenderItem<T>;
}

// keep-comment: the body of every scrolling screen in the tabs; dialogs go beside it
export default function TabScreen<T>({
  ref,
  header,
  onScroll,
  contentContainerStyle,
  ...body
}: ContentProps | ListProps<T>) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const listRef = useRef<FlatList<T>>(null);
  const viewportRef = useRef<ComponentRef<typeof View>>(null);
  const titleRef = useRef<ComponentRef<typeof Text>>(null);
  const offset = useRef(0);
  const { visible, onScroll: trackScroll, hide } = useBackToTop(onScroll);

  const scrollTo = useCallback(
    (y: number, animated: boolean) => {
      const animate = animated && !reducedMotion;
      scrollRef.current?.scrollTo({ y, animated: animate });
      listRef.current?.scrollToOffset({ offset: y, animated: animate });
    },
    [reducedMotion],
  );

  const scrollToTop = useCallback(
    (animated = true) => {
      scrollTo(0, animated);
      // keep-comment: an animated scroll hides it on the way up; hiding it first would make it flash back
      if (!animated) hide();
    },
    [scrollTo, hide],
  );

  const scrollIntoView = useCallback(
    (target: ComponentRef<typeof View> | null) => {
      target?.measureInWindow((_x, targetTop) => {
        viewportRef.current?.measureInWindow((_vx, viewportTop) => {
          scrollTo(Math.max(0, offset.current + targetTop - viewportTop), true);
        });
      });
    },
    [scrollTo],
  );

  useImperativeHandle(ref, () => ({ scrollToTop, scrollIntoView }), [scrollToTop, scrollIntoView]);
  useTabPressToTop(scrollToTop);

  const pressToTop = () => {
    scrollToTop();
    if (titleRef.current) AccessibilityInfo.sendAccessibilityEvent(titleRef.current, "focus");
  };

  const scrolling = {
    scrollEventThrottle: 16,
    onScroll: (event: Parameters<typeof trackScroll>[0]) => {
      offset.current = event.nativeEvent.contentOffset.y;
      trackScroll(event);
    },
    // keep-comment: only while the button shows, or a short page gets an empty strip under its last content
    contentContainerStyle: visible ? withBackToTopClearance(contentContainerStyle) : contentContainerStyle,
  };

  return (
    <View testID="tab-screen" style={[s.screen, { backgroundColor: theme.colors.background }]}>
      {header != null && (
        <ScreenTitleContext value={titleRef}>
          <View testID="tab-screen-header" style={s.header}>
            {header}
          </View>
        </ScreenTitleContext>
      )}
      <View ref={viewportRef} collapsable={false} style={s.screen}>
        {body.renderItem ? (
          <FlatList<T> {...body} {...scrolling} ref={listRef} />
        ) : (
          <ScrollView {...body} {...scrolling} ref={scrollRef} />
        )}
        <BackToTopButton visible={visible} onPress={pressToTop} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  screen: {
    flex: 1,
  },
  header: {
    paddingTop: 8,
  },
});
