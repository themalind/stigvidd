// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { userThemeAtom } from "@/atoms/user-theme-atom";
import { basemapAtom, saveBasemap } from "@/atoms/basemap-atom";
import { snackbarAtom } from "@/atoms/snackbar-atoms";
import { APP_THEMES, AppDarkTheme, AppDefaultTheme, type ThemeChoice } from "@/constants/theme";
import { getAllByType, getByType } from "@/test/composites";
import { settle } from "@/test/flush";
import { focusManager, QueryClient } from "@tanstack/react-query";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, render, screen, waitFor } from "@testing-library/react-native";
import { NavigationBar } from "expo-navigation-bar";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { getDefaultStore } from "jotai";
import { queryClientAtom } from "jotai-tanstack-query";
import { AppState, AppStateStatus, Platform, View } from "react-native";
import { Modal, Portal, Text } from "react-native-paper";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import RootErrorBoundary from "@/components/status/root-error-boundary";
import RootLayout, { ErrorBoundary } from "@/app/_layout";

const mockLogWarn = jest.fn();
const mockTrack = jest.fn();
const mockInitAuth = jest.fn();
const mockRegisterPush = jest.fn();
const mockLoadUserTheme = jest.fn();
const mockLoadStoredLanguage = jest.fn();
const mockPruneTrailCardCache = jest.fn();
const mockInitMapTiler = jest.fn();
const mockInitMapCache = jest.fn();
const mockLogError = jest.fn();
const mockRemoveListener = jest.fn();
const mockClearLastResponse = jest.fn();
const mockRemoveAppStateListener = jest.fn();
const mockNavigate = jest.fn();
const ANCHORED = { withAnchor: true };

// Read inside the hooks, so a test can sign in or take the fonts away before the render.
let mockAuth: { user: { id: string } | null; isLoading: boolean };
let mockFontsLoaded: boolean;
let mockFontError: Error | null;
// The notification the app was opened by, and the listener for ones arriving while it is open.
let mockLastResponse: unknown;
let mockReceived: ((notification: unknown) => void) | undefined;
// Drawn inside the navigator, standing in for the screen that is open.
let mockScreenContent: unknown;
let mockPathname: string;
// The app-state handler the query cache follows the foreground with.
let appStateChanged: ((status: AppStateStatus) => void) | undefined;

// keep-comment: the hooks below subscribe to it, so rerender() reaches their callers as a context change would
const mockChangeListeners = new Set<() => void>();
let mockChangeCount = 0;
function mockSubscribe(listener: () => void) {
  mockChangeListeners.add(listener);
  return () => mockChangeListeners.delete(listener);
}
function mockChanges() {
  return mockChangeCount;
}

jest.mock("@/components/auth/auth-provider", () => ({
  useAuth: function useAuth() {
    jest.requireActual("react").useSyncExternalStore(mockSubscribe, mockChanges);
    return mockAuth;
  },
  useInitAuth: () => mockInitAuth(),
}));

jest.mock("@expo-google-fonts/inter", () => ({
  Inter_600SemiBold: "Inter_600SemiBold",
  useFonts: () => [mockFontsLoaded, mockFontError],
}));

jest.mock("expo-notifications", () => ({
  setNotificationHandler: jest.fn(),
  useLastNotificationResponse: function useLastNotificationResponse() {
    jest.requireActual("react").useSyncExternalStore(mockSubscribe, mockChanges);
    return mockLastResponse;
  },
  clearLastNotificationResponse: () => mockClearLastResponse(),
  addNotificationReceivedListener: (callback: (notification: unknown) => void) => {
    mockReceived = callback;
    return { remove: mockRemoveListener };
  },
  AndroidImportance: { MAX: 5 },
}));

// The route and query-key maps stay real; only the registration, which talks to Expo's push service, is replaced.
jest.mock("@/services/notifications", () => ({
  ...jest.requireActual("@/services/notifications"),
  registerForPushNotificationsAsync: () => mockRegisterPush(),
}));

jest.mock("expo-router", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const React = require("react");
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require("react-native");
  const Stack = ({ children }: { children: React.ReactNode }) =>
    React.createElement(View, { testID: "root-stack" }, children, mockScreenContent);
  Stack.Screen = function StackScreen() {
    return null;
  };
  return {
    Stack,
    router: { navigate: (...args: unknown[]) => mockNavigate(...args) },
    usePathname: () => mockPathname,
    useNavigationContainerRef: () => ({ getRootState: () => ({ routes: [{ name: "(tabs)" }] }) }),
  };
});

jest.mock("expo-navigation-bar", () => ({ NavigationBar: { setStyle: jest.fn() } }));

// GestureHandlerRootView needs a native module that Jest has none of; a plain View is the same box.
jest.mock("react-native-gesture-handler", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require("react-native");
  return { GestureHandlerRootView: View };
});

// initTelemetry() runs when this file imports the layout, before any test body could spy on it.
jest.mock("@/services/telemetry", () => {
  let calls = 0;
  return { initTelemetry: () => (calls += 1), telemetryCalls: () => calls };
});

jest.mock("@/services/logger", () => ({
  logger: {
    error: (...args: unknown[]) => mockLogError(...args),
    warn: (...args: unknown[]) => mockLogWarn(...args),
    info: jest.fn(),
    debug: jest.fn(),
  },
}));

jest.mock("@/services/analytics", () => ({ track: (...args: unknown[]) => mockTrack(...args) }));

// Registers a background task with TaskManager at import; nothing here needs it.
jest.mock("@/services/location-task", () => ({}));

jest.mock("@/atoms/user-theme-atom", () => ({
  ...jest.requireActual("@/atoms/user-theme-atom"),
  loadUserTheme: () => mockLoadUserTheme(),
}));

// The real i18n instance still has to initialise — every string on screen comes from it.
jest.mock("@/i18n", () => ({
  ...jest.requireActual("@/i18n"),
  loadStoredLanguage: () => mockLoadStoredLanguage(),
}));

jest.mock("@/hooks/trail/useTrailCard", () => ({ pruneTrailCardCache: () => mockPruneTrailCardCache() }));
jest.mock("@/components/map/map-style", () => ({ initMapTiler: () => mockInitMapTiler() }));
jest.mock("@/utils/map/map-cache", () => ({ initMapCache: () => mockInitMapCache() }));
const { telemetryCalls } = jest.requireMock("@/services/telemetry");

const USER = { id: "user-1" };
const INSETS = { top: 47, left: 0, right: 0, bottom: 34 };
const store = getDefaultStore();
const storageGetItem = jest.mocked(AsyncStorage.getItem);
const realGetItem = storageGetItem.getMockImplementation();

function realStorageRead(key: string) {
  if (!realGetItem) throw new Error("expected the AsyncStorage mock to have an implementation");
  return realGetItem(key);
}

function tap(type: string | undefined, identifier = "notif-1") {
  mockLastResponse = { notification: { request: { identifier, content: { data: type ? { type } : {} } } } };
}

// The layout mounts the app's providers itself, so it gets only the insets expo-router's
// SafeAreaProvider hands it — not the provider, a native view that would show up in the empty
// tree the gate draws. The flush is part of mounting: the startup effects resolve a tick later,
// and a late promise sets an atom outside act().
async function show() {
  const rendered = await render(
    <SafeAreaInsetsContext.Provider value={INSETS}>
      <RootLayout />
    </SafeAreaInsetsContext.Provider>,
  );
  await settle();
  return rendered;
}

// A theme change re-renders the layout without remounting it.
async function rerender(theme: ThemeChoice = "bivack") {
  await act(async () => {
    store.set(userThemeAtom, theme);
    mockChangeCount += 1;
    for (const listener of mockChangeListeners) listener();
  });
}

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  mockAuth = { user: null, isLoading: false };
  mockFontsLoaded = true;
  mockFontError = null;
  mockLastResponse = null;
  mockReceived = undefined;
  mockScreenContent = null;
  mockPathname = "/";
  mockLoadUserTheme.mockResolvedValue("auto");
  mockLoadStoredLanguage.mockResolvedValue(undefined);
  mockRegisterPush.mockResolvedValue(undefined);
  store.set(userThemeAtom, "auto");
  store.set(snackbarAtom, { visible: false, message: "", type: "success" });
  jest.spyOn(QueryClient.prototype, "invalidateQueries").mockReturnValue(Promise.resolve());
  appStateChanged = undefined;
  jest
    .spyOn(AppState, "addEventListener")
    .mockImplementation((type: string, handler: (status: AppStateStatus) => void) => {
      if (type === "change") appStateChanged = handler;
      return { remove: mockRemoveAppStateListener };
    });
});

afterEach(() => {
  jest.restoreAllMocks();
  if (realGetItem) storageGetItem.mockImplementation(realGetItem);
  Platform.OS = "ios";
  focusManager.setFocused(undefined);
});

it("catches a crash anywhere in the app as the last resort", () => {
  expect(ErrorBoundary).toBe(RootErrorBoundary);
});

// Nothing is drawn until the stored session is restored, so the signed-out app never flashes.
it("draws nothing until the stored session has resolved", async () => {
  mockAuth = { user: null, isLoading: true };
  await show();

  expect(screen.toJSON()).toBeNull();
});

// Nothing is drawn until the heading font lands, so headings never reflow out of the system font.
it("draws nothing until the app's own font has loaded", async () => {
  mockFontsLoaded = false;
  await show();

  expect(screen.toJSON()).toBeNull();
});

it("shows the navigator when the font fails to load", async () => {
  mockFontsLoaded = false;
  mockFontError = new Error("font missing");
  await show();

  expect(screen.getByTestId("root-stack")).toBeTruthy();
});

it("shows the navigator once the session and the font are both in", async () => {
  await show();

  expect(screen.getByTestId("root-stack")).toBeTruthy();
  expect(screen.getByTestId("root-container")).toBeTruthy();
});

// The restore starts outside the gate above, which would otherwise wait for something never begun.
it("starts restoring the session even while it is drawing nothing", async () => {
  mockAuth = { user: null, isLoading: true };
  await show();

  expect(screen.toJSON()).toBeNull();
  expect(mockInitAuth).toHaveBeenCalled();
});

// Telemetry is set up at bundle evaluation, so a crash before the gate opens is still reported.
it("starts telemetry once for the whole app, not once per render", async () => {
  expect(telemetryCalls()).toBe(1);

  await show();
  await rerender();
  await screen.unmount();
  await show();

  expect(telemetryCalls()).toBe(1);
});

it("dresses the app in the light theme", async () => {
  await show();

  expect(screen.getByTestId("root-container")).toHaveStyle({
    flex: 1,
    backgroundColor: AppDefaultTheme.colors.background,
  });
  expect(getByType(StatusBar).props.style).toBe("dark");
});

// A dark status bar over a dark app is invisible, so the two have to move together.
it("dresses the app in the dark theme, status bar and all", async () => {
  await show();
  await rerender("bivack");

  expect(screen.getByTestId("root-container")).toHaveStyle({ backgroundColor: AppDarkTheme.colors.background });
  expect(getByType(StatusBar).props.style).toBe("light");
});

it("gives iOS screens the theme's status bar style, not the system's", async () => {
  await show();
  expect(getByType(Stack).props.screenOptions.statusBarStyle).toBe("dark");

  await rerender("bivack");
  expect(getByType(Stack).props.screenOptions.statusBarStyle).toBe("light");
});

it("leaves Android's status bar to StatusBar", async () => {
  Platform.OS = "android";
  await show();
  await rerender("bivack");

  expect(getByType(Stack).props.screenOptions.statusBarStyle).toBeUndefined();
});

// Every theme in the picker has to reach the app, not just the two that "auto" switches between.
it("dresses the app in a picked theme beyond light and dark", async () => {
  const norrsken = APP_THEMES.find((t) => t.id === "norrsken")?.theme;
  if (!norrsken) throw new Error("expected norrsken");
  await show();
  await rerender("norrsken");

  expect(screen.getByTestId("root-container")).toHaveStyle({ backgroundColor: norrsken.colors.background });
  expect(getByType(StatusBar).props.style).toBe("light");
});

// Android's navigation bar is the one part of the chrome the theme cannot reach through React.
it("tells Android's navigation bar which theme it is on", async () => {
  Platform.OS = "android";
  await show();
  await rerender("bivack");

  expect(NavigationBar.setStyle).toHaveBeenCalledWith("light");
});

it("leaves the navigation bar alone on iOS, which has none", async () => {
  await show();
  await rerender("bivack");

  expect(NavigationBar.setStyle).not.toHaveBeenCalled();
});

// The choice is stored on the device, so the app has to come back up in it.
it("restores the stored theme at startup", async () => {
  mockLoadUserTheme.mockResolvedValue("bivack");
  await show();
  await settle();

  expect(store.get(userThemeAtom)).toBe("bivack");
  expect(screen.getByTestId("root-container")).toHaveStyle({ backgroundColor: AppDarkTheme.colors.background });
});

it("restores the stored basemap at startup", async () => {
  store.set(basemapAtom, "outdoor");
  await saveBasemap("satellite");
  await show();
  await settle();

  expect(store.get(basemapAtom)).toBe("satellite");
});

it("draws nothing until the stored basemap is restored", async () => {
  let restore: (value: string | null) => void = () => {};
  jest.mocked(AsyncStorage.getItem).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        restore = resolve;
      }),
  );
  await show();

  expect(screen.queryByTestId("root-container")).toBeNull();

  await act(async () => restore("satellite"));

  expect(store.get(basemapAtom)).toBe("satellite");
  expect(screen.getByTestId("root-container")).toBeTruthy();
});

it("draws nothing until the stored theme is restored", async () => {
  let restore: (value: ThemeChoice) => void = () => {};
  mockLoadUserTheme.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        restore = resolve;
      }),
  );
  await show();

  expect(screen.queryByTestId("root-container")).toBeNull();

  await act(async () => restore("bivack"));

  expect(screen.getByTestId("root-container")).toHaveStyle({ backgroundColor: AppDarkTheme.colors.background });
});

// The jotai query atoms build a client of their own unless they are handed this one.
it("hands the app's query client to the atoms", async () => {
  // It has to be the client the provider mounted the tree on, not just any QueryClient.
  const mounted: QueryClient[] = [];
  jest.spyOn(QueryClient.prototype, "mount").mockImplementation(function (this: QueryClient) {
    mounted.push(this);
  });

  await show();
  await settle();

  expect(mounted).toHaveLength(1);
  expect(store.get(queryClientAtom)).toBe(mounted[0]);
});

// A new client per render would empty the cache under every screen that reads it.
it("keeps one query client for the app's lifetime", async () => {
  await show();
  await settle();
  const first = store.get(queryClientAtom);

  await rerender();

  expect(store.get(queryClientAtom)).toBe(first);
});

it("prepares the language, the map style and the tile cache at startup", async () => {
  await show();
  await settle();

  expect(mockLoadStoredLanguage).toHaveBeenCalledTimes(1);
  expect(mockPruneTrailCardCache).toHaveBeenCalledTimes(1);
  expect(mockInitMapTiler).toHaveBeenCalledTimes(1);
  expect(mockInitMapCache).toHaveBeenCalledTimes(1);
});

it("logs a stored language it cannot read", async () => {
  mockLoadStoredLanguage.mockRejectedValue(new Error("storage unavailable"));
  await show();
  await settle();

  expect(mockLogWarn).toHaveBeenCalledWith("Loading the stored language failed", {
    errorMessage: "Error: storage unavailable",
  });
});

// Re-running these on every render would re-open the tile database mid-session.
it("prepares them once, however often the app re-renders", async () => {
  await show();
  await settle();
  await rerender();
  await rerender("petroleum");

  expect(mockInitMapCache).toHaveBeenCalledTimes(1);
  expect(mockPruneTrailCardCache).toHaveBeenCalledTimes(1);
});

// A push token belongs to an account, so registration waits for sign-in.
it("waits for a signed-in user before it registers for push", async () => {
  await show();
  await settle();

  expect(mockRegisterPush).not.toHaveBeenCalled();

  mockAuth = { user: USER, isLoading: false };
  await rerender();

  expect(mockRegisterPush).toHaveBeenCalledTimes(1);
});

// A device that will not give a token must not take the app down at startup.
it("logs a failed push registration rather than crashing on it", async () => {
  mockRegisterPush.mockRejectedValue(new Error("no token"));
  mockAuth = { user: USER, isLoading: false };
  await show();
  await settle();

  expect(mockLogError).toHaveBeenCalledWith(
    "Push notification registration failed",
    expect.objectContaining({ errorMessage: expect.stringContaining("no token") }),
  );
});

// A notification arriving while the app is open refreshes the list it is about, and moves no one.
it("refreshes the lists a notification arriving in the foreground is about", async () => {
  await show();
  await settle();

  await act(() => mockReceived?.({ request: { content: { data: { type: "friend_request" } } } }));

  expect(QueryClient.prototype.invalidateQueries).toHaveBeenCalledWith({ queryKey: ["friends", "incoming"] });
  expect(mockNavigate).not.toHaveBeenCalled();
});

it("ignores a foreground notification of a type it knows nothing about", async () => {
  await show();
  await settle();

  await act(() => mockReceived?.({ request: { content: { data: { type: "kaffepaus" } } } }));
  await act(() => mockReceived?.({ request: { content: {} } }));

  expect(QueryClient.prototype.invalidateQueries).not.toHaveBeenCalled();
});

// The listener outlives the component otherwise, and a second mount would refresh twice.
it("stops listening when the app's root goes away", async () => {
  await show();
  await settle();

  await screen.unmount();

  expect(mockRemoveListener).toHaveBeenCalled();
});

it("opens the screen a tapped notification points at, and refreshes it", async () => {
  tap("hike_share");
  mockAuth = { user: USER, isLoading: false };
  await show();
  await settle();

  expect(mockNavigate).toHaveBeenCalledWith("/(tabs)/(profile-stack)/user/shared-hikes", ANCHORED);
  expect(QueryClient.prototype.invalidateQueries).toHaveBeenCalledWith({ queryKey: ["shared-hikes"] });
  expect(mockClearLastResponse).toHaveBeenCalledTimes(1);
  expect(mockTrack).toHaveBeenCalledWith("push.opened", { type: "hike_share", routed: true });
});

function tapBoardPost(identifier: string) {
  mockLastResponse = {
    notification: {
      request: { identifier: "notif-board", content: { data: { type: "event_post", eventIdentifier: identifier } } },
    },
  };
}

// The event never lands under this mock, so the board also shows that a stuck navigation does not swallow the tap.
it("opens a board post with its event beneath the board", async () => {
  tapBoardPost("ev1");
  mockAuth = { user: USER, isLoading: false };
  await show();
  await settle();

  expect(mockNavigate.mock.calls).toEqual([["/(tabs)/events/event/ev1", ANCHORED]]);
  await waitFor(() => expect(mockNavigate).toHaveBeenCalledTimes(2), { timeout: 8000 });

  expect(mockNavigate.mock.calls[1]).toEqual(["/(tabs)/events/board/ev1", ANCHORED]);
}, 10000);

it("adds no event above a board that is already open on the post's event", async () => {
  mockPathname = "/events/board/ev1";
  tapBoardPost("ev1");
  mockAuth = { user: USER, isLoading: false };
  await show();
  await settle();

  expect(mockNavigate.mock.calls).toEqual([["/(tabs)/events/board/ev1", ANCHORED]]);
});

// A cold start waits for the session before navigating, or it lands on a screen with no account.
it("holds a tap until the session is back", async () => {
  tap("friend_request");
  await show();
  await settle();

  expect(mockNavigate).not.toHaveBeenCalled();

  mockAuth = { user: USER, isLoading: false };
  await rerender();

  expect(mockNavigate).toHaveBeenCalledWith("/(tabs)/(profile-stack)/user/friends", ANCHORED);
});

// The OS keeps reporting the same tap after a restart, so it is only acted on once.
it("acts on the same tap only once", async () => {
  tap("friend_request");
  mockAuth = { user: USER, isLoading: false };
  await show();
  await settle();

  expect(mockNavigate).toHaveBeenCalledTimes(1);

  // A token refresh hands out a new user object, which is what the effect watches.
  mockAuth = { user: { ...USER }, isLoading: false };
  await rerender();
  await rerender("petroleum");

  expect(mockNavigate).toHaveBeenCalledTimes(1);
});

it("does not act again on the tap Android hands back when it relaunches a killed app", async () => {
  tap("hike_share");
  mockAuth = { user: USER, isLoading: false };
  const first = await show();
  await settle();
  await first.unmount();

  await show();
  await settle();

  expect(mockNavigate).toHaveBeenCalledTimes(1);
});

it("does not act again on an older tap Android hands back after a newer one was handled", async () => {
  tap("hike_share");
  mockAuth = { user: USER, isLoading: false };
  const first = await show();
  await settle();
  await first.unmount();

  tap("friend_request", "notif-2");
  const second = await show();
  await settle();
  await second.unmount();

  tap("hike_share");
  await show();
  await settle();

  expect(mockNavigate).toHaveBeenCalledTimes(2);
});

it("still acts on a new tap after a restart", async () => {
  tap("hike_share");
  mockAuth = { user: USER, isLoading: false };
  const first = await show();
  await settle();
  await first.unmount();

  tap("friend_request", "notif-2");
  await show();
  await settle();

  expect(mockNavigate).toHaveBeenLastCalledWith("/(tabs)/(profile-stack)/user/friends", ANCHORED);
});

// Only the first read is held: a later one held forever would jam the module's claim queue for the whole file. keep-comment: hidden cross-test hazard
function holdFirstClaim() {
  let release: () => void = () => undefined;
  let held = false;
  storageGetItem.mockImplementation((key: string) => {
    if (key !== "@stigvidd_handled_notifications" || held) return realStorageRead(key);
    held = true;
    return new Promise((resolve) => {
      release = () => resolve(null);
    });
  });
  return () => act(async () => release());
}

async function signOutDuringClaim() {
  const releaseClaim = holdFirstClaim();
  tap("hike_share");
  mockAuth = { user: USER, isLoading: false };
  await show();

  mockAuth = { user: null, isLoading: false };
  await rerender();
  await releaseClaim();
  await settle();
}

it("does not open a tap's screen for a user signed out while the tap was being checked", async () => {
  await signOutDuringClaim();

  expect(mockNavigate).not.toHaveBeenCalled();
});

it("does not open a tap's screen for another user who signed in while the tap was being checked", async () => {
  const releaseClaim = holdFirstClaim();
  tap("hike_share");
  mockAuth = { user: USER, isLoading: false };
  await show();

  mockAuth = { user: { id: "user-2" }, isLoading: false };
  await rerender();
  await releaseClaim();
  await settle();

  expect(mockNavigate).not.toHaveBeenCalled();
});

it("opens a tap the user was signed out during once they sign back in", async () => {
  await signOutDuringClaim();

  mockAuth = { user: USER, isLoading: false };
  await rerender("petroleum");
  await settle();

  expect(mockNavigate).toHaveBeenCalledTimes(1);
  expect(mockNavigate).toHaveBeenCalledWith("/(tabs)/(profile-stack)/user/shared-hikes", ANCHORED);
});

it("opens a tap again on the next launch when navigating to it failed", async () => {
  mockNavigate.mockImplementationOnce(() => {
    throw new Error("navigator not ready");
  });
  tap("hike_share");
  mockAuth = { user: USER, isLoading: false };
  const first = await show();
  await settle();
  await first.unmount();

  await show();
  await settle();

  expect(mockNavigate).toHaveBeenCalledTimes(2);
  expect(mockNavigate).toHaveBeenLastCalledWith("/(tabs)/(profile-stack)/user/shared-hikes", ANCHORED);
});

it("still opens a tap once, and only once, when storage is broken", async () => {
  storageGetItem.mockImplementation((key: string) =>
    key === "@stigvidd_handled_notifications" ? Promise.reject(new Error("disk full")) : realStorageRead(key),
  );
  tap("hike_share");
  mockAuth = { user: USER, isLoading: false };
  await show();
  await settle();

  mockAuth = { user: { ...USER }, isLoading: false };
  await rerender();
  await rerender("petroleum");

  expect(mockNavigate).toHaveBeenCalledTimes(1);
});

it("logs a tap it could not navigate to rather than losing it silently", async () => {
  mockNavigate.mockImplementationOnce(() => {
    throw new Error("navigator not ready");
  });
  tap("hike_share");
  mockAuth = { user: USER, isLoading: false };
  await show();
  await settle();

  expect(mockLogError).toHaveBeenCalledWith("Notification navigation failed", {
    type: "hike_share",
    errorMessage: "Error: navigator not ready",
  });
});

it("stays put for a tap that carries no type, and for one it cannot place", async () => {
  tap(undefined);
  mockAuth = { user: USER, isLoading: false };
  await show();
  await settle();

  expect(mockNavigate).not.toHaveBeenCalled();

  tap("kaffepaus", "notif-2");
  await rerender();

  expect(mockNavigate).not.toHaveBeenCalled();
  expect(QueryClient.prototype.invalidateQueries).not.toHaveBeenCalled();
  expect(mockTrack).toHaveBeenCalledWith("push.opened", { type: "unknown", routed: false });
  expect(mockLogWarn).toHaveBeenCalledWith("Unknown notification type", { type: "kaffepaus" });
});

// The tabs carry their own headers, so the stack draws none above them.
it("gives the tab navigator no header of its own", async () => {
  await show();

  const tabs = getAllByType(Stack.Screen).find((node) => node.props.name === "(tabs)");
  expect(tabs?.props.options).toEqual({ headerShown: false });
});

// Every screen raises the snackbar through an atom, so it is mounted once at the root, above the navigator.
it("carries the snackbar above the whole app", async () => {
  await show();
  await settle();

  await act(async () => {
    store.set(snackbarAtom, { visible: true, message: "Sparat", type: "success" });
  });

  expect(screen.getByText("Sparat")).toBeTruthy();
});

// React Native draws later siblings over earlier ones, so among views that do not contain each
// other, the order of a depth-first walk is the order they are stacked in.
function drawOrder(testIds: string[]) {
  const order: string[] = [];
  const walk = (node: unknown) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (node === null || typeof node !== "object") return;
    const { props, children } = node as { props?: { testID?: string }; children?: unknown[] };
    if (props?.testID && testIds.includes(props.testID)) order.push(props.testID);
    children?.forEach(walk);
  };
  walk(screen.toJSON());
  return order;
}

// Paper portals stack in mount order, and a modal is one. A message raised while a modal is open —
// a report sent from the obstacle list — has to land on top of it.
it("draws the snackbar over a modal that is open on the screen", async () => {
  mockScreenContent = (
    <Portal>
      <Modal visible onDismiss={() => {}}>
        <View testID="open-modal">
          <Text>Hinder</Text>
        </View>
      </Modal>
    </Portal>
  );
  await show();
  await settle();

  await act(async () => {
    store.set(snackbarAtom, { visible: true, message: "Rapporten är skickad", type: "success" });
  });

  expect(screen.getByTestId("open-modal")).not.toContainElement(screen.getByText("Rapporten är skickad"));
  expect(drawOrder(["open-modal", "snackbar-message"])).toEqual(["open-modal", "snackbar-message"]);
});

// React Query refetches on window focus, and a phone has no window: the return from background says so.
it("follows the app in and out of the foreground with the query cache", async () => {
  await show();

  await act(() => appStateChanged?.("background"));
  expect(focusManager.isFocused()).toBe(false);

  await act(() => appStateChanged?.("active"));
  expect(focusManager.isFocused()).toBe(true);
});
