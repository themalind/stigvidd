// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { permission } from "@/test/location";
import {
  getBackgroundPermissionsAsync,
  getForegroundPermissionsAsync,
  requestForegroundPermissionsAsync,
} from "expo-location";
import { setPlatform } from "@/test/platform";
import { ApiError } from "@/api/core/api-error";
import CreateHikeScreen from "@/app/(tabs)/(profile-stack)/user/create-hike";
import { stigviddUserAtom } from "@/atoms/user-atoms";
import { SCREEN_PADDING } from "@/constants/constants";
import { AppDarkTheme, AppDefaultTheme } from "@/constants/theme";
import { USER_LOCATION_KEY } from "@/hooks/location/useUserLocation";
import { queryByType } from "@/test/composites";
import { settle } from "@/test/flush";
import { renderWithProviders, SeededAtom } from "@/test/render";
import { QueryClient } from "@tanstack/react-query";
import { screen, userEvent, waitFor, within } from "@testing-library/react-native";
import { ActivityIndicator, AppState, AppStateStatus, Linking } from "react-native";

const user = userEvent.setup();

const mockGetPermissions = jest.mocked(getForegroundPermissionsAsync);
const mockRequestPermissions = jest.mocked(requestForegroundPermissionsAsync);
const mockGetBackgroundPermissions = jest.mocked(getBackgroundPermissionsAsync);
const mockBack = jest.fn();
const mockCanGoBack = jest.fn();

jest.mock("expo-location");

jest.mock("expo-router", () => ({
  router: {
    back: () => mockBack(),
    canGoBack: () => mockCanGoBack(),
  },
}));

// HikeRecorder has its own suite; this screen only decides whether it may appear.
jest.mock("@/components/hike/recorder/hike-recorder", () => {
  const React = jest.requireActual("react");
  const { View } = jest.requireActual("react-native");
  return { __esModule: true, default: () => React.createElement(View, { testID: "hike-recorder" }) };
});

// location-task registers a background task at import; only the dialog's two limits are needed.
const mockHasHikeInProgress = jest.fn();

jest.mock("@/services/location-task", () => ({
  INACTIVITY_TIMEOUT: 60 * 60 * 1000,
  MAX_DURATION: 12 * 60 * 60 * 1000,
  hasHikeInProgress: () => mockHasHikeInProgress(),
}));

// A plain atom lets each test state the user's load outcome directly.
jest.mock("@/atoms/user-atoms", () => {
  const { atom } = jest.requireActual("jotai");
  return { stigviddUserAtom: atom({ isLoading: false, isError: false, error: null }) };
});

interface UserState {
  isLoading?: boolean;
  isError?: boolean;
  error?: unknown;
}

function userAtoms({ isLoading = false, isError = false, error = null }: UserState = {}) {
  return [[stigviddUserAtom, { isLoading, isError, error }] as SeededAtom];
}

// The AppState listener the screen installs for a return from settings, and its unsubscribe.
let onAppState: ((state: AppStateStatus) => void) | null = null;
const mockRemoveListener = jest.fn();
let invalidate: jest.SpyInstance;

beforeEach(() => {
  onAppState = null;
  mockCanGoBack.mockReturnValue(false);
  mockGetBackgroundPermissions.mockResolvedValue(permission({ granted: true, canAskAgain: false }));
  mockHasHikeInProgress.mockResolvedValue(false);
  jest.spyOn(AppState, "addEventListener").mockImplementation((_type, listener) => {
    onAppState = listener;
    return { remove: mockRemoveListener };
  });
  // renderWithProviders builds the client, so the screen's invalidation is observed on the prototype.
  invalidate = jest.spyOn(QueryClient.prototype, "invalidateQueries");
});

async function foreground(state: AppStateStatus = "active") {
  await settle();
  onAppState?.(state);
  await settle();
}

type AppTheme = typeof AppDefaultTheme | typeof AppDarkTheme;

async function showGranted(atoms = userAtoms(), theme: AppTheme = AppDefaultTheme) {
  mockGetPermissions.mockResolvedValue(permission({ granted: true, canAskAgain: false }));
  const rendered = await renderWithProviders(<CreateHikeScreen />, { initialAtoms: atoms, theme });
  await screen.findByTestId("create-hike-screen");
  return rendered;
}

async function showDisclosure({ foregroundGranted = false, atoms = userAtoms() } = {}) {
  mockGetPermissions.mockResolvedValue(permission({ granted: foregroundGranted, canAskAgain: true }));
  const rendered = await renderWithProviders(<CreateHikeScreen />, { initialAtoms: atoms });
  await screen.findByText("Stigvidd behöver din plats");
  return rendered;
}

// The denied screen is reached only by refusing the prompt.
async function showDenied({ canAskAgain = true, atoms = userAtoms(), theme = AppDefaultTheme } = {}) {
  mockGetPermissions.mockResolvedValue(permission({ granted: false, canAskAgain: true }));
  mockRequestPermissions.mockResolvedValue(permission({ granted: false, canAskAgain }));
  const rendered = await renderWithProviders(<CreateHikeScreen />, { initialAtoms: atoms, theme });
  await screen.findByText("Fortsätt");
  await user.press(screen.getByText("Fortsätt"));
  await screen.findByTestId("create-hike-denied");
  return rendered;
}

// Paper's Icon hides itself from accessibility, so it needs includeHiddenElements.
function paperIcon(name: string) {
  return screen.queryByTestId(`icon-${name}`, { includeHiddenElements: true });
}

// --- the permission gate ---------------------------------------------------------------

// The disclosure stands ahead of the system prompt: the mount reads the status, never asks.
it("reads the current permission on arrival and never prompts for it", async () => {
  await showDisclosure();

  expect(mockGetPermissions).toHaveBeenCalled();
  expect(mockRequestPermissions).not.toHaveBeenCalled();
});

it("shows nothing but a spinner while the status is still being read", async () => {
  mockGetPermissions.mockReturnValue(new Promise(() => {}));
  await renderWithProviders(<CreateHikeScreen />, { initialAtoms: userAtoms() });

  expect(queryByType(ActivityIndicator)).not.toBeNull();
  expect(screen.queryByText("Stigvidd behöver din plats")).not.toBeOnTheScreen();
  expect(screen.queryByTestId("hike-recorder")).not.toBeOnTheScreen();
});

it("does not hold the creator back while the user profile is still loading", async () => {
  await showGranted(userAtoms({ isLoading: true }));

  expect(screen.getByTestId("hike-recorder")).toBeOnTheScreen();
});

// An already-granted permission is not prompted for again.
it("goes straight to the creator when the permission is already granted", async () => {
  await showGranted();

  expect(screen.getByTestId("hike-recorder")).toBeOnTheScreen();
  expect(screen.queryByText("Stigvidd behöver din plats")).not.toBeOnTheScreen();
});

it("puts the disclosure in the way when the permission is missing", async () => {
  await showDisclosure();

  expect(screen.getByText("Stigvidd behöver din plats")).toBeOnTheScreen();
  expect(screen.getByText(/spelar Stigvidd in var du befinner dig/)).toBeOnTheScreen();
  expect(screen.getByText(/appen är stängd eller inte används/)).toBeOnTheScreen();
  expect(screen.getByText(/delas inte med någon annan/)).toBeOnTheScreen();
  expect(screen.getByText(/medan du aktivt spelar in/)).toBeOnTheScreen();
  expect(screen.queryByTestId("hike-recorder")).not.toBeOnTheScreen();
});

describe("on Android", () => {
  beforeEach(() => {
    setPlatform("android");
  });

  it("shows the disclosure when foreground is granted but background is not", async () => {
    mockGetBackgroundPermissions.mockResolvedValue(permission({ granted: false, canAskAgain: true }));

    await showDisclosure({ foregroundGranted: true });

    expect(screen.getByText("Stigvidd behöver din plats")).toBeOnTheScreen();
    expect(screen.queryByTestId("hike-recorder")).not.toBeOnTheScreen();
  });

  it("leaves a hike under way on screen when background is not granted", async () => {
    mockGetBackgroundPermissions.mockResolvedValue(permission({ granted: false, canAskAgain: true }));
    mockHasHikeInProgress.mockResolvedValue(true);

    await showGranted();

    expect(screen.getByTestId("hike-recorder")).toBeOnTheScreen();
    expect(screen.queryByText("Stigvidd behöver din plats")).not.toBeOnTheScreen();
  });

  it("opens the creator after Fortsätt without a second disclosure", async () => {
    mockGetBackgroundPermissions.mockResolvedValue(permission({ granted: false, canAskAgain: true }));
    await showDisclosure({ foregroundGranted: true });
    mockRequestPermissions.mockResolvedValue(permission({ granted: true, canAskAgain: true }));

    await user.press(screen.getByText("Fortsätt"));
    expect(await screen.findByTestId("hike-recorder")).toBeOnTheScreen();
  });

  it("goes straight to the creator when background is granted too", async () => {
    await showGranted();

    expect(screen.getByTestId("hike-recorder")).toBeOnTheScreen();
    expect(mockGetBackgroundPermissions).toHaveBeenCalled();
  });

  it("offers the disclosure when the background status cannot be read", async () => {
    mockGetBackgroundPermissions.mockRejectedValue(new Error("location service unavailable"));

    await showDisclosure({ foregroundGranted: true });

    expect(screen.getByText("Stigvidd behöver din plats")).toBeOnTheScreen();
  });
});

it("does not read the background status on iOS", async () => {
  mockGetBackgroundPermissions.mockResolvedValue(permission({ granted: false, canAskAgain: true }));

  await showGranted();

  expect(screen.getByTestId("hike-recorder")).toBeOnTheScreen();
  expect(mockGetBackgroundPermissions).not.toHaveBeenCalled();
});

// The disclosure takes an explicit choice; a tap outside does not dismiss it.
it("does not let the disclosure be tapped away", async () => {
  await showDisclosure();

  await user.press(screen.getByTestId("location-disclosure-backdrop"));

  expect(screen.getByText("Stigvidd behöver din plats")).toBeOnTheScreen();
  expect(mockRequestPermissions).not.toHaveBeenCalled();
  expect(mockBack).not.toHaveBeenCalled();
  expect(mockCanGoBack).not.toHaveBeenCalled();
});

it("raises the system prompt on Fortsätt", async () => {
  await showDisclosure();
  mockRequestPermissions.mockResolvedValue(permission({ granted: true, canAskAgain: false }));

  await user.press(screen.getByText("Fortsätt"));

  expect(mockRequestPermissions).toHaveBeenCalled();
});

it("opens the creator once the prompt is granted", async () => {
  await showDisclosure();
  mockRequestPermissions.mockResolvedValue(permission({ granted: true, canAskAgain: false }));

  await user.press(screen.getByText("Fortsätt"));
  expect(await screen.findByTestId("hike-recorder")).toBeOnTheScreen();
  expect(screen.queryByText("Stigvidd behöver din plats")).not.toBeOnTheScreen();
});

// A permission granted in-app refreshes the shared userLocation query, which otherwise keeps the
// Borås fallback for the home hero, the map camera and every trail distance.
it("refreshes the shared location query when the permission arrives", async () => {
  await showDisclosure();
  mockRequestPermissions.mockResolvedValue(permission({ granted: true, canAskAgain: false }));

  await user.press(screen.getByText("Fortsätt"));
  await screen.findByTestId("hike-recorder");

  expect(invalidate).toHaveBeenCalledWith({ queryKey: USER_LOCATION_KEY });
});

it("shows the denied screen when the prompt is refused", async () => {
  await showDenied();

  expect(screen.getByText("Platsåtkomst behövs")).toBeOnTheScreen();
  expect(screen.getByText(/Du behöver dela din plats/)).toBeOnTheScreen();
  expect(paperIcon("map-marker-off-outline")).toBeTruthy();
});

it("leaves the screen on Inte nu when there is somewhere to go back to", async () => {
  mockCanGoBack.mockReturnValue(true);
  await showDisclosure();

  await user.press(screen.getByText("Inte nu"));

  expect(mockBack).toHaveBeenCalled();
});

// There is no back stack on the tab's first screen, so the dialog cannot close through router.back().
it("falls back to the denied screen on Inte nu when there is no back stack", async () => {
  mockCanGoBack.mockReturnValue(false);
  mockGetBackgroundPermissions.mockResolvedValue(permission({ granted: true, canAskAgain: false }));
  await showDisclosure();

  await user.press(screen.getByText("Inte nu"));
  await screen.findByTestId("create-hike-denied");

  expect(screen.getByText("Platsåtkomst behövs")).toBeOnTheScreen();
  expect(mockBack).not.toHaveBeenCalled();
});

// --- the denied screen -----------------------------------------------------------------

it("offers another try while the OS still allows the prompt", async () => {
  await showDenied({ canAskAgain: true });

  expect(screen.getByText("Tillåt plats")).toBeOnTheScreen();
  expect(screen.queryByText(/under Plats i appens inställningar/)).not.toBeOnTheScreen();
  expect(screen.queryByText("Öppna inställningar")).not.toBeOnTheScreen();
});

it("asks again from the denied screen, and moves on when it is granted", async () => {
  await showDenied({ canAskAgain: true });
  mockRequestPermissions.mockResolvedValue(permission({ granted: true, canAskAgain: false }));

  await user.press(screen.getByText("Tillåt plats"));
  expect(await screen.findByTestId("hike-recorder")).toBeOnTheScreen();
});

// Once the OS stops offering the prompt, the only way back is the settings app.
it("sends the user to settings once the OS stops offering the prompt", async () => {
  await showDenied({ canAskAgain: false });

  expect(screen.queryByText("Tillåt plats")).not.toBeOnTheScreen();
  expect(screen.getByText(/under Plats i appens inställningar/)).toBeOnTheScreen();
  expect(screen.getByText("Öppna inställningar")).toBeOnTheScreen();
});

it("opens the system settings from that button", async () => {
  const openSettings = jest.spyOn(Linking, "openSettings").mockResolvedValue(undefined);
  await showDenied({ canAskAgain: false });

  await user.press(screen.getByText("Öppna inställningar"));

  expect(openSettings).toHaveBeenCalled();
});

// openSettings rejects where there is no settings deep link, and the rejection is handled.
it("survives a settings call the platform refuses", async () => {
  jest.spyOn(Linking, "openSettings").mockRejectedValue(new Error("unsupported"));
  await showDenied({ canAskAgain: false });

  await user.press(screen.getByText("Öppna inställningar"));

  expect(screen.getByTestId("create-hike-denied")).toBeOnTheScreen();
});

// --- the return from settings ----------------------------------------------------------

it("listens for a foreground return only while the permission is denied", async () => {
  await showGranted();
  expect(AppState.addEventListener).not.toHaveBeenCalled();

  await screen.unmount();
  await showDenied();
  expect(AppState.addEventListener).toHaveBeenCalledWith("change", expect.any(Function));
});

// The AppState listener only reads the permission status; requesting from it livelocks the
// Android permission dialog.
it("reads the status on a foreground return rather than prompting again", async () => {
  await showDenied();
  mockGetPermissions.mockClear();
  mockRequestPermissions.mockClear();
  mockGetPermissions.mockResolvedValue(permission({ granted: false, canAskAgain: true }));

  await foreground();

  expect(mockGetPermissions).toHaveBeenCalled();
  expect(mockRequestPermissions).not.toHaveBeenCalled();
});

it("picks up a permission granted in the settings app", async () => {
  await showDenied();
  invalidate.mockClear();
  mockGetPermissions.mockResolvedValue(permission({ granted: true, canAskAgain: false }));

  await foreground();

  expect(screen.getByTestId("hike-recorder")).toBeOnTheScreen();
  expect(invalidate).toHaveBeenCalledWith({ queryKey: USER_LOCATION_KEY });
});

// The user may have switched "ask every time" to "never" while away, which kills the retry button.
it("refreshes whether the OS will still ask, on the way back", async () => {
  await showDenied({ canAskAgain: true });
  expect(screen.getByText("Tillåt plats")).toBeOnTheScreen();

  mockGetPermissions.mockResolvedValue(permission({ granted: false, canAskAgain: false }));
  await foreground();

  expect(screen.queryByText("Tillåt plats")).not.toBeOnTheScreen();
  expect(screen.getByText("Öppna inställningar")).toBeOnTheScreen();
});

it("ignores transitions that are not a return to the foreground", async () => {
  await showDenied();
  mockGetPermissions.mockClear();

  await foreground("background");
  await foreground("inactive");

  expect(mockGetPermissions).not.toHaveBeenCalled();
});

// The listener has no business being live during a recording.
it("drops the listener once the permission comes through", async () => {
  await showDenied();
  mockGetPermissions.mockResolvedValue(permission({ granted: true, canAskAgain: false }));

  await foreground();

  expect(mockRemoveListener).toHaveBeenCalled();
});

// --- the failed user load --------------------------------------------------------------

// A recording in progress must stay reachable when the profile cannot be fetched.
it("keeps the creator when the user profile fails with 401", async () => {
  await showGranted(userAtoms({ isError: true, error: new ApiError("expired", 401) }));

  expect(screen.getByTestId("hike-recorder")).toBeOnTheScreen();
  expect(screen.queryByText("Inte inloggad")).not.toBeOnTheScreen();
});

// Both are broken, but only one of them is something the user can act on from here.
it("puts the permission problem ahead of the failed user load", async () => {
  await showDenied({ atoms: userAtoms({ isError: true, error: new ApiError("nope", 404) }) });

  expect(screen.getByText("Platsåtkomst behövs")).toBeOnTheScreen();
  expect(screen.queryByText("Hittades inte")).not.toBeOnTheScreen();
});

// --- chrome ----------------------------------------------------------------------------

it("heads the creator with a back button, the title and the info button", async () => {
  await showGranted();

  expect(screen.getByText("Skapa promenad")).toBeOnTheScreen();
  expect(screen.getByTestId("create-hike-info")).toBeOnTheScreen();
  expect(screen.getByTestId("back-button")).toBeOnTheScreen();
});

it("leaves the back arrow to Android's own header", async () => {
  setPlatform("android");
  await showGranted();
  expect(screen.queryByTestId("back-button")).not.toBeOnTheScreen();
  expect(screen.getByText("Skapa promenad")).toBeOnTheScreen();
});

it("keeps the recording rules behind the info button", async () => {
  await showGranted();
  expect(screen.queryByText("Innan du börjar")).not.toBeOnTheScreen();

  await user.press(screen.getByRole("button", { name: "Innan du börjar" }));
  await screen.findByText("Innan du börjar");

  expect(screen.getByText(/Inspelningen fortsätter i bakgrunden/)).toBeOnTheScreen();
  expect(screen.getByText(/60 minuter stoppas inspelningen/)).toBeOnTheScreen();
  expect(screen.getByText(/efter 12 timmar/)).toBeOnTheScreen();
  expect(screen.getByText(/trimma början och slutet/)).toBeOnTheScreen();
});

// Opened as a reference, the dialog drops the Start button and the "don't show again" opt-out.
it("opens that dialog as a reference, not as the start confirmation", async () => {
  await showGranted();

  await user.press(screen.getByRole("button", { name: "Innan du börjar" }));
  await screen.findByText("Innan du börjar");

  expect(screen.getByText("Ok")).toBeOnTheScreen();
  expect(screen.queryByText("Starta vandring")).not.toBeOnTheScreen();
  expect(screen.queryByText("Visa inte detta igen")).not.toBeOnTheScreen();
});

it("closes the info dialog again", async () => {
  await showGranted();
  await user.press(screen.getByRole("button", { name: "Innan du börjar" }));
  await screen.findByText("Innan du börjar");

  await user.press(screen.getByText("Ok"));
  await waitFor(() => expect(screen.queryByText("Innan du börjar")).not.toBeOnTheScreen());
});

// --- layout and colour -----------------------------------------------------------------

it("sits on the theme's background, in both themes", async () => {
  await showGranted();
  expect(screen.getByTestId("create-hike-screen")).toHaveStyle({
    backgroundColor: AppDefaultTheme.colors.background,
  });

  await screen.unmount();
  await showGranted(userAtoms(), AppDarkTheme);
  expect(screen.getByTestId("create-hike-screen")).toHaveStyle({
    backgroundColor: AppDarkTheme.colors.background,
  });
});

it("gives the creator the full height below the header, inset by the screen padding", async () => {
  await showGranted();

  expect(screen.getByTestId("create-hike-screen")).toHaveStyle({ flex: 1, paddingTop: 8, paddingBottom: 20 });
  expect(screen.getByTestId("create-hike-content")).toHaveStyle({
    flex: 1,
    paddingHorizontal: SCREEN_PADDING,
  });
});

it("uses the shared header: back button, title and info on one row", async () => {
  await showGranted();

  expect(screen.getByTestId("create-hike-header")).toHaveStyle({ paddingHorizontal: SCREEN_PADDING });
  const bar = screen.getByTestId("create-hike-header-bar");
  expect(within(bar).getByTestId("back-button")).toBeOnTheScreen();
  expect(within(bar).getByRole("header", { name: "Skapa promenad" })).toBeOnTheScreen();
  expect(within(bar).getByTestId("create-hike-info")).toBeOnTheScreen();
});

it("draws the denied state's icon as a filled circle in the theme's container colour", async () => {
  await showDenied({ theme: AppDarkTheme });

  expect(screen.getByTestId("create-hike-denied-icon")).toHaveStyle({
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: AppDarkTheme.colors.secondaryContainer,
  });
  expect(paperIcon("map-marker-off-outline")?.props.color).toBe(AppDarkTheme.colors.onSecondaryContainer);
});

// A full-width line of explanation reads badly centred; the cap is what keeps it a block.
it("centres the denied explanation and caps its width", async () => {
  await showDenied();

  expect(screen.getByText(/Du behöver dela din plats/)).toHaveStyle({ textAlign: "center", maxWidth: 320 });
  expect(screen.getByText("Platsåtkomst behövs")).toHaveStyle({ textAlign: "center", fontSize: 18 });
});

it("offers the disclosure when the permission status cannot be read", async () => {
  mockGetPermissions.mockRejectedValue(new Error("location service unavailable"));
  await renderWithProviders(<CreateHikeScreen />, { initialAtoms: userAtoms() });
  expect(await screen.findByText("Stigvidd behöver din plats")).toBeOnTheScreen();
});
