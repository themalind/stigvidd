// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import TrailWalkFollow from "@/components/trail/walk/trail-walk-follow";
import { snackbarAtom } from "@/atoms/snackbar-atoms";
import { ActiveHike, Segment, WalkedTrail } from "@/data/types";
import { getDialog, hideDialog } from "@/services/dialog";
import { deferred } from "@/test/deferred";
import { permission, position } from "@/test/location";
import { renderWithProviders } from "@/test/render";
import { act, screen, userEvent } from "@testing-library/react-native";
import {
  getCurrentPositionAsync,
  getLastKnownPositionAsync,
  LocationObject,
  requestForegroundPermissionsAsync,
} from "expo-location";
import { ReactNode } from "react";

jest.mock("expo-location");

let mockFocused = true;
jest.mock("expo-router", () => ({
  ...jest.requireActual("expo-router"),
  useIsFocused: () => mockFocused,
}));

const mockRequestPermission = jest.mocked(requestForegroundPermissionsAsync);
const mockLastKnown = jest.mocked(getLastKnownPositionAsync);
const mockCurrentPosition = jest.mocked(getCurrentPositionAsync);

const mockStart = jest.fn();
const mockStop = jest.fn();
const mockStopAtEnd = jest.fn();
const mockReset = jest.fn();
let mockTracking: { isTracking: boolean; hike: ActiveHike; currentSegment: Segment | null };
let mockCoverage: unknown = null;
let mockControls: {
  startLabel: string;
  discard?: { label: string; question: string };
  saveLabel?: string;
  resumeLabel?: string;
  slim?: boolean;
  startBusy?: boolean;
  onStart: () => void;
  onResume: () => void;
  onReset: () => Promise<void>;
};

jest.mock("@/services/use-location-tracking", () => ({
  useLocationTracking: () => ({
    ...mockTracking,
    startTracking: mockStart,
    stopTracking: mockStop,
    stopAtTrailEnd: mockStopAtEnd,
    resetTracking: mockReset,
    liveCoordinates: [],
    getActiveTime: () => 65_000,
  }),
}));

jest.mock("@/hooks/trail/useTrailWalkCoverage", () => ({
  useTrailWalkCoverage: () => mockCoverage,
}));

// keep-comment: the map and the controls have their own suites; here they show what they were given
jest.mock("@/components/map/route-follow-view", () => {
  const { Text, View } = jest.requireActual("react-native");
  const ReactActual = jest.requireActual("react");
  return {
    __esModule: true,
    default: ({
      covered,
      offRouteLine,
      header,
      footer,
    }: {
      covered?: unknown[];
      offRouteLine?: unknown[];
      header?: ReactNode;
      footer?: ReactNode;
    }) =>
      ReactActual.createElement(
        View,
        null,
        ReactActual.createElement(Text, { testID: "covered" }, JSON.stringify(covered)),
        ReactActual.createElement(Text, { testID: "off-route" }, JSON.stringify(offRouteLine ?? null)),
        header,
        footer,
      ),
  };
});

jest.mock("@/components/hike/recorder/recording-controls", () => {
  const { Text } = jest.requireActual("react-native");
  const ReactActual = jest.requireActual("react");
  return {
    __esModule: true,
    default: (props: typeof mockControls) => {
      mockControls = props;
      return ReactActual.createElement(Text, { testID: "recording-controls" }, props.startLabel);
    },
  };
});

jest.mock("@/components/hike/recorder/save-hike-form", () => {
  const { Text } = jest.requireActual("react-native");
  const ReactActual = jest.requireActual("react");
  return {
    __esModule: true,
    default: ({ onSaveSuccess }: { onSaveSuccess: () => void }) =>
      ReactActual.createElement(Text, { testID: "save-form", onPress: onSaveSuccess }, "form"),
  };
});

const RYA: WalkedTrail = { identifier: "rya", name: "Rya åsar", stack: "map" };

function segment(): Segment {
  return { coordinates: [], distance: 0, startTime: 0 };
}

function idle(): typeof mockTracking {
  return { isTracking: false, hike: { segments: [], totalDistance: 0, totalTime: 0 }, currentSegment: null };
}

function walkingRya(isTracking = true): typeof mockTracking {
  return {
    isTracking,
    hike: { segments: [segment()], totalDistance: 1500, totalTime: 0, trail: RYA },
    currentSegment: isTracking ? segment() : null,
  };
}

const OFF_TRAIL = {
  metres: 40,
  position: { latitude: 57.7, longitude: 12.9 },
  nearest: { latitude: 57.7004, longitude: 12.9 },
};

function coverage(offTrail: typeof OFF_TRAIL | null = null, finished = false) {
  return {
    finished,
    percent: 37.8,
    metres: 1000,
    trailMetres: 4000,
    covered: [
      [
        { latitude: 57.7, longitude: 12.9 },
        { latitude: 57.71, longitude: 12.91 },
      ],
    ],
    offTrail,
  };
}

const PATH = [
  [12.94, 57.72],
  [12.95, 57.73],
];

function show(path: GeoJSON.Position[] = PATH, isLoading = false) {
  return renderWithProviders(<TrailWalkFollow trail={RYA} path={path} isLoading={isLoading} />);
}

async function pressStart() {
  await act(async () => mockControls.onStart());
}

beforeEach(() => {
  mockTracking = idle();
  mockCoverage = null;
  mockFocused = true;
  hideDialog();
  mockRequestPermission.mockResolvedValue(permission({ granted: true }));
  mockLastKnown.mockResolvedValue(position(57.7201, 12.9401));
});

it("offers to start the walk, with no state to show yet", async () => {
  await show();

  expect(screen.getByTestId("recording-controls")).toHaveTextContent("Gå leden");
  expect(mockControls.slim).toBe(true);
  expect(screen.getByText("Räknas till dina achievements.")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Så funkar achievements" })).toBeOnTheScreen();
  expect(screen.queryByTestId("trail-walk-header")).not.toBeOnTheScreen();
});

it("starts a walk of this trail, and resumes without restarting it", async () => {
  await show();

  await pressStart();
  await act(async () => mockControls.onResume());

  expect(mockStart).toHaveBeenNthCalledWith(1, RYA);
  expect(mockStart).toHaveBeenNthCalledWith(2);
});

it("does not start far from the trail, says so and offers directions there", async () => {
  mockLastKnown.mockResolvedValue(position(59.33, 18.06));
  await show();

  await pressStart();

  expect(mockStart).not.toHaveBeenCalled();
  expect(getDialog()?.title).toBe("Du är för långt från leden");

  await act(async () => getDialog()?.actions[1]?.onPress?.());
  expect(getDialog()?.title).toBe("Vägbeskrivning");
});

it.each([
  {
    reason: "location access is denied",
    message: "Åtkomst till plats nekades.",
    path: PATH,
    arrange: () => mockRequestPermission.mockResolvedValue(permission({ granted: false })),
  },
  {
    reason: "the position is too uncertain to tell",
    message: expect.stringContaining("Din plats är för osäker"),
    path: PATH,
    arrange: () => mockLastKnown.mockResolvedValue(position(57.75, 12.94, { accuracy: 3000 })),
  },
  {
    reason: "the position cannot be read",
    message: "Kunde inte hämta plats, försök igen.",
    path: PATH,
    arrange: () => {
      mockLastKnown.mockResolvedValue(null);
      mockCurrentPosition.mockRejectedValue(new Error("ingen GPS"));
    },
  },
  {
    reason: "the trail could not be loaded",
    message: "Kunde inte ladda kartdata",
    path: [],
    arrange: () => undefined,
  },
])("does not start when $reason, and says so", async ({ message, path, arrange }) => {
  arrange();
  const { store } = await show(path);

  await pressStart();

  expect(mockStart).not.toHaveBeenCalled();
  expect(store.get(snackbarAtom)).toMatchObject({ visible: true, type: "error", message });
});

it("cannot be started while the trail loads", async () => {
  await show([], true);

  expect(mockControls.startBusy).toBe(true);
});

it("says it is locating while the position is read, and then starts", async () => {
  const fix = deferred<LocationObject>();
  mockLastKnown.mockReturnValue(fix.promise);
  await show();
  expect(mockControls.startBusy).toBe(false);

  await pressStart();
  expect(mockControls.startBusy).toBe(true);
  expect(screen.getByTestId("recording-controls")).toHaveTextContent("Hittar din position…");

  await act(async () => fix.resolve(position(57.7201, 12.9401)));
  expect(mockStart).toHaveBeenCalledWith(RYA);
  expect(mockControls.startBusy).toBe(false);
});

it.each([
  { where: "at the trail", fixAt: position(57.7201, 12.9401) },
  { where: "far away", fixAt: position(59.33, 18.06) },
])("does nothing when the position comes after the screen is left, $where", async ({ fixAt }) => {
  const fix = deferred<LocationObject>();
  mockLastKnown.mockReturnValue(fix.promise);
  const { unmount } = await show();
  await pressStart();

  await unmount();
  await act(async () => fix.resolve(fixAt));

  expect(mockStart).not.toHaveBeenCalled();
  expect(getDialog()).toBeNull();
});

it("says nothing when the position cannot be read after the screen is left", async () => {
  const fix = deferred<LocationObject>();
  mockLastKnown.mockReturnValue(fix.promise);
  const { store, unmount } = await show();
  await pressStart();

  await unmount();
  await act(async () => fix.reject(new Error("ingen GPS")));

  expect(store.get(snackbarAtom).visible).toBe(false);
});

it("shows the walk's state and draws the walked parts as map positions", async () => {
  mockTracking = walkingRya();
  mockCoverage = coverage();

  await show();

  expect(screen.getByText("Gå leden · spelar in")).toBeOnTheScreen();
  expect(screen.queryByText("Räknas till dina achievements.")).not.toBeOnTheScreen();
  expect(screen.getByText("37 %")).toBeOnTheScreen();
  expect(screen.getByText("1.50 km")).toBeOnTheScreen();
  expect(screen.getByText("3.00 km")).toBeOnTheScreen();
  expect(JSON.parse(screen.getByTestId("covered").props.children)).toEqual([
    [
      [12.9, 57.7],
      [12.91, 57.71],
    ],
  ]);
});

it("warns and draws the way back while off the trail and recording", async () => {
  mockTracking = walkingRya();
  mockCoverage = coverage(OFF_TRAIL);

  await show();

  expect(screen.getByText("Du går bredvid leden")).toBeOnTheScreen();
  expect(JSON.parse(screen.getByTestId("off-route").props.children)).toEqual([
    [12.9, 57.7],
    [12.9, 57.7004],
  ]);
});

it("says nothing about the trail's side while paused", async () => {
  mockTracking = walkingRya(false);
  mockCoverage = coverage(OFF_TRAIL);

  await show();

  expect(screen.getByText("Gå leden · pausad")).toBeOnTheScreen();
  expect(screen.queryByText("Du går bredvid leden")).not.toBeOnTheScreen();
  expect(screen.getByTestId("off-route")).toHaveTextContent("null");
});

it("shows no controls over another trail's walk or a plain recording", async () => {
  mockTracking = { ...walkingRya(), hike: { ...walkingRya().hike, trail: { ...RYA, identifier: "toarp" } } };
  const { rerender } = await show();
  expect(screen.queryByTestId("recording-controls")).not.toBeOnTheScreen();
  expect(screen.queryByTestId("trail-walk-header")).not.toBeOnTheScreen();

  mockTracking = { ...walkingRya(), hike: { ...walkingRya().hike, trail: undefined } };
  await rerender(<TrailWalkFollow trail={RYA} path={[]} isLoading={false} />);
  expect(screen.queryByTestId("recording-controls")).not.toBeOnTheScreen();
});

describe("at the end of the trail", () => {
  function walkEnded(trailEnd: ActiveHike["trailEnd"], isTracking = false): typeof mockTracking {
    const walking = walkingRya(isTracking);
    return { ...walking, hike: { ...walking.hike, trailEnd } };
  }

  it("stops the walk by itself, once", async () => {
    mockTracking = walkingRya();
    mockCoverage = coverage();
    const { rerender } = await show();
    expect(mockStopAtEnd).not.toHaveBeenCalled();

    mockCoverage = coverage(null, true);
    await rerender(<TrailWalkFollow trail={RYA} path={PATH} isLoading={false} />);
    mockCoverage = coverage(null, true);
    await rerender(<TrailWalkFollow trail={RYA} path={PATH} isLoading={false} />);

    expect(mockStopAtEnd).toHaveBeenCalledTimes(1);
    expect(mockStop).not.toHaveBeenCalled();
  });

  it.each([
    { walk: "the user kept walking past the end", tracking: () => walkEnded("passed", true) },
    { walk: "the walk is paused", tracking: () => walkingRya(false) },
    {
      walk: "the walk is of another trail",
      tracking: () => ({ ...walkingRya(), hike: { ...walkingRya().hike, trail: { ...RYA, identifier: "toarp" } } }),
    },
    {
      walk: "nothing worth saving has been walked",
      tracking: () => ({ ...walkingRya(), hike: { ...walkingRya().hike, segments: [], totalDistance: 5 } }),
    },
  ])("does not stop when $walk", async ({ tracking }) => {
    mockTracking = tracking();
    mockCoverage = coverage(null, true);

    await show();

    expect(mockStopAtEnd).not.toHaveBeenCalled();
  });

  it("celebrates without promising a badge, and saves the walk", async () => {
    mockTracking = walkEnded("reached");
    mockReset.mockResolvedValue(undefined);
    await show();

    expect(screen.getByText("Snyggt gått!")).toBeOnTheScreen();
    expect(screen.getByText("Du har gått Rya åsar. Spara turen så räknar vi ihop den.")).toBeOnTheScreen();

    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Spara turen" }));
    expect(screen.queryByText("Snyggt gått!")).not.toBeOnTheScreen();
    await user.press(await screen.findByTestId("save-form"));

    expect(mockReset).toHaveBeenCalled();
  });

  it("stops while another tab is in view, and celebrates once the trail's screen is back", async () => {
    mockFocused = false;
    mockTracking = walkingRya();
    mockCoverage = coverage(null, true);
    const { rerender } = await show();
    expect(mockStopAtEnd).toHaveBeenCalledTimes(1);

    mockTracking = walkEnded("reached");
    await rerender(<TrailWalkFollow trail={RYA} path={PATH} isLoading={false} />);
    expect(screen.queryByText("Snyggt gått!")).not.toBeOnTheScreen();

    mockFocused = true;
    mockTracking = walkEnded("reached");
    await rerender(<TrailWalkFollow trail={RYA} path={PATH} isLoading={false} />);
    expect(screen.getByText("Snyggt gått!")).toBeOnTheScreen();
  });

  it("keeps walking from the celebration", async () => {
    mockTracking = walkEnded("reached");
    await show();

    await userEvent.setup().press(screen.getByRole("button", { name: "Fortsätt gå" }));

    expect(mockStart).toHaveBeenCalledWith();
  });

  it("leaves the walk paused when the celebration is closed beside it", async () => {
    mockTracking = walkEnded("reached");
    await show();

    await userEvent.setup().press(screen.getByTestId("trail-walk-finish-backdrop"));

    expect(screen.queryByText("Snyggt gått!")).not.toBeOnTheScreen();
    expect(screen.getByTestId("recording-controls")).toBeOnTheScreen();
    expect(mockStart).not.toHaveBeenCalled();
  });

  it("stays closed after a visit to another tab", async () => {
    mockTracking = walkEnded("reached");
    const { rerender } = await show();
    await userEvent.setup().press(screen.getByTestId("trail-walk-finish-backdrop"));

    for (const focused of [false, true]) {
      mockFocused = focused;
      mockTracking = walkEnded("reached");
      await rerender(<TrailWalkFollow trail={RYA} path={PATH} isLoading={false} />);
    }

    expect(screen.queryByText("Snyggt gått!")).not.toBeOnTheScreen();
  });

  it("does not celebrate again at a pause after the end", async () => {
    mockTracking = walkEnded("passed");

    await show();

    expect(screen.queryByText("Snyggt gått!")).not.toBeOnTheScreen();
    expect(mockControls.saveLabel).toBe("Spara turen");
  });
});

it("offers to save so far, keep walking or discard at a pause", async () => {
  mockTracking = walkingRya(false);

  await show();

  expect(mockControls).toMatchObject({
    discard: { label: "Släng turen", question: "Det du har gått sedan du startade sparas inte." },
    saveLabel: "Spara så långt",
    resumeLabel: "Fortsätt gå",
  });
});

it("resets the walk from its controls", async () => {
  mockTracking = walkingRya(false);
  mockReset.mockResolvedValue(undefined);
  await show();

  await act(() => mockControls.onReset());

  expect(mockReset).toHaveBeenCalled();
});
