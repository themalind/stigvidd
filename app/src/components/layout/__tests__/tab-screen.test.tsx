// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { BACK_TO_TOP_CLEARANCE } from "@/components/layout/back-to-top-button";
import ScreenHeader from "@/components/layout/screen-header";
import TabScreen, { type TabScreenHandle } from "@/components/layout/tab-screen";
import { AppDarkTheme, AppDefaultTheme } from "@/constants/theme";
import { defined } from "@/test/defined";
import { stubMeasureInWindow } from "@/test/measure";
import { renderWithProviders } from "@/test/render";
import { FAR_DOWN, scrollTo } from "@/test/scroll";
import { act, screen, userEvent, within } from "@testing-library/react-native";
import { type ComponentProps, type ComponentRef, createRef, type ReactElement, type Ref } from "react";
import { AccessibilityInfo, RefreshControl, ScrollView, StyleSheet, Text, type View } from "react-native";

const user = userEvent.setup();

const mockUseTabPressToTop = jest.fn();
const mockUseReducedMotion = jest.fn();

jest.mock("@/hooks/useTabPressToTop", () => ({
  useTabPressToTop: (scrollToTop: () => void) => mockUseTabPressToTop(scrollToTop),
}));

jest.mock("react-native-reanimated", () => ({
  ...jest.requireActual("react-native-reanimated/mock"),
  useReducedMotion: () => mockUseReducedMotion(),
}));

// keep-comment: Jest's ScrollView is a class with one shared scrollTo, which FlatList also ends up calling
const nativeScrollTo = (ScrollView as unknown as { prototype: { scrollTo: jest.Mock } }).prototype.scrollTo;

interface BodyProps {
  ref?: Ref<TabScreenHandle>;
  header?: ReactElement;
  onScroll?: () => void;
  contentContainerStyle?: { padding?: number; paddingBottom?: number };
  refreshControl?: ReactElement<ComponentProps<typeof RefreshControl>>;
}

const content = (props: BodyProps) => (
  <TabScreen testID="body" {...props}>
    <Text>b</Text>
  </TabScreen>
);

const list = (props: BodyProps) => (
  <TabScreen
    testID="body"
    data={["a", "b"]}
    keyExtractor={(row) => row}
    renderItem={({ item }) => <Text>{item}</Text>}
    {...props}
  />
);

const scrollBodyTo = (y: number) => scrollTo("body", y);

const bottomPadding = () =>
  StyleSheet.flatten(screen.getByTestId("body").props.contentContainerStyle)?.paddingBottom as number | undefined;

beforeEach(() => {
  jest.clearAllMocks();
  mockUseReducedMotion.mockReturnValue(false);
});

describe.each([
  ["content", content],
  ["a list", list],
])("with %s", (_name, body) => {
  it("draws the content, and the header outside what scrolls", async () => {
    await renderWithProviders(body({ header: <Text>Rubrik</Text> }));

    const scrolling = within(screen.getByTestId("body"));
    expect(scrolling.getByText("b")).toBeOnTheScreen();
    expect(screen.getByText("Rubrik")).toBeOnTheScreen();
    expect(scrolling.queryByText("Rubrik")).toBeNull();
  });

  it("shows the button only far down the content", async () => {
    await renderWithProviders(body({}));
    expect(screen.queryByTestId("back-to-top")).toBeNull();

    await scrollBodyTo(FAR_DOWN);
    expect(screen.getByTestId("back-to-top")).toBeOnTheScreen();

    await scrollBodyTo(100);
    expect(screen.queryByTestId("back-to-top")).toBeNull();
  });

  it("makes room for the button under the content only while it shows", async () => {
    await renderWithProviders(body({ contentContainerStyle: { paddingBottom: 20 } }));
    expect(bottomPadding()).toBe(20);

    await scrollBodyTo(FAR_DOWN);

    expect(bottomPadding()).toBe(BACK_TO_TOP_CLEARANCE);
  });

  it("keeps the content's own bottom padding when it is larger", async () => {
    await renderWithProviders(body({ contentContainerStyle: { padding: 120 } }));

    await scrollBodyTo(FAR_DOWN);

    expect(bottomPadding()).toBe(120);
  });

  it("scrolls to the top when the button is pressed", async () => {
    await renderWithProviders(body({}));
    await scrollBodyTo(FAR_DOWN);

    await user.press(screen.getByRole("button", { name: "Tillbaka till toppen" }));

    expect(nativeScrollTo).toHaveBeenCalledWith(expect.objectContaining({ y: 0, animated: true }));
  });

  it("jumps without animation when reduced motion is on", async () => {
    mockUseReducedMotion.mockReturnValue(true);
    await renderWithProviders(body({}));
    await scrollBodyTo(FAR_DOWN);

    await user.press(screen.getByRole("button", { name: "Tillbaka till toppen" }));

    expect(nativeScrollTo).toHaveBeenCalledWith(expect.objectContaining({ y: 0, animated: false }));
  });

  it("scrolls to the top when the open tab is pressed", async () => {
    await renderWithProviders(body({}));
    const onTabPress = defined(mockUseTabPressToTop.mock.lastCall, "tab press")[0] as () => void;

    await act(() => onTabPress());

    expect(nativeScrollTo).toHaveBeenCalledWith(expect.objectContaining({ y: 0, animated: true }));
  });

  it("lets the screen jump to the top itself, which hides the button", async () => {
    const ref = createRef<TabScreenHandle>();
    await renderWithProviders(body({ ref }));
    await scrollBodyTo(FAR_DOWN);

    await act(() => defined(ref.current, "handle").scrollToTop(false));

    expect(nativeScrollTo).toHaveBeenCalledWith(expect.objectContaining({ y: 0, animated: false }));
    expect(screen.queryByTestId("back-to-top")).toBeNull();
  });

  it("still calls the screen's own onScroll", async () => {
    const onScroll = jest.fn();
    await renderWithProviders(body({ onScroll }));

    await scrollBodyTo(FAR_DOWN);

    expect(onScroll).toHaveBeenCalledTimes(1);
  });

  it("passes the pull-to-refresh control through", async () => {
    const control = <RefreshControl refreshing={false} onRefresh={jest.fn()} />;
    await renderWithProviders(body({ refreshControl: control }));

    expect(screen.getByTestId("body").props.refreshControl).toBe(control);
  });
});

it("scrolls a part of the content up to the top edge, from wherever it is scrolled", async () => {
  await stubMeasureInWindow({ x: 0, y: 150, width: 390, height: 650 });
  const ref = createRef<TabScreenHandle>();
  await renderWithProviders(content({ ref }));
  await scrollBodyTo(300);
  const target = {
    measureInWindow: (callback: (x: number, y: number) => void) => callback(0, 500),
  } as unknown as ComponentRef<typeof View>;

  await act(() => defined(ref.current, "handle").scrollIntoView(target));

  expect(nativeScrollTo).toHaveBeenCalledWith(expect.objectContaining({ y: 650, animated: true }));
});

// keep-comment: the tab's stack already clears the status bar, so its inset here would double the gap
it("leaves the status bar to the tab's stack instead of adding its inset again", async () => {
  await renderWithProviders(content({ header: <Text>Rubrik</Text> }));

  expect(StyleSheet.flatten(screen.getByTestId("tab-screen-header").props.style)?.paddingTop).toBeUndefined();
});

it.each([
  ["light", AppDefaultTheme],
  ["dark", AppDarkTheme],
])("fills the screen with the %s theme's background", async (_name, theme) => {
  await renderWithProviders(content({}), { theme });

  expect(screen.getByTestId("tab-screen")).toHaveStyle({ flex: 1, backgroundColor: theme.colors.background });
});

it("moves a screen reader to the title when the button is pressed", async () => {
  await renderWithProviders(content({ header: <ScreenHeader title="Naturguide" /> }));
  await scrollBodyTo(FAR_DOWN);

  await user.press(screen.getByRole("button", { name: "Tillbaka till toppen" }));

  expect(AccessibilityInfo.sendAccessibilityEvent).toHaveBeenCalledWith(expect.anything(), "focus");
});

it("leaves a screen reader alone on a screen without a title", async () => {
  await renderWithProviders(content({}));
  await scrollBodyTo(FAR_DOWN);

  await user.press(screen.getByRole("button", { name: "Tillbaka till toppen" }));

  expect(AccessibilityInfo.sendAccessibilityEvent).not.toHaveBeenCalled();
});
