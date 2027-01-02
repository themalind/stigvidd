// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { createHike } from "@/api/hikes";
import { trackAppState } from "@/test/app-state";
import { fix, NOW, segment as recordedSegment } from "@/test/fixtures/recording";
import { RYA } from "@/test/fixtures/trail";
import TrailWalkFollow from "@/components/trail/walk/trail-walk-follow";
import { snackbarAtom } from "@/atoms/snackbar-atoms";
import { ActiveHike, Segment } from "@/data/types";
import { getDialog, hideDialog } from "@/services/dialog";
import { clearHikeState, mutateHikeState, readHikeState } from "@/services/location-task";
import { Trim } from "@/components/hike/trim-hike";
import { deferred } from "@/test/deferred";
import { drainTimers } from "@/test/flush";
import { permission, position } from "@/test/location";
import { renderWithProviders } from "@/test/render";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, screen, userEvent, waitFor, within } from "@testing-library/react-native";
import {
  getCurrentPositionAsync,
  getLastKnownPositionAsync,
  LocationObject,
  requestForegroundPermissionsAsync,
} from "expo-location";
import { ReactNode } from "react";
import { AppState } from "react-native";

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
const mockCloseEnd = jest.fn();
const mockReset = jest.fn();
const mockDismissNotification = jest.fn().mockResolvedValue(undefined);
let mockTracking: { isTracking: boolean; hike: ActiveHike; currentSegment: Segment | null };
let mockCoverage: unknown = null;
let mockIsSaving = false;
let mockControls: {
  startLabel: string;
  discard?: { label: string; question: string };
  saveLabel?: string;
  resumeLabel?: string;
  slim?: boolean;
  startBusy?: boolean;
  trimsFirst?: boolean;
  lockedText?: string;
  onSave: (trim?: Trim) => void;
  onStart: () => void;
  onResume: () => void;
  onReset: () => Promise<void>;
};

jest.mock("@/services/trail-end-notification", () => ({
  dismissTrailEndNotification: () => mockDismissNotification(),
}));

jest.mock("@/services/use-location-tracking", () => ({
  useLocationTracking: () => ({
    ...mockTracking,
    startTracking: mockStart,
    stopTracking: mockStop,
    closeTrailEnd: mockCloseEnd,
    resetTracking: mockReset,
    clearSaved: jest.requireActual("@/services/location-task").clearSavedHike,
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
  const { useIsSavingHike } = jest.requireActual("@/hooks/hike/useSaveHike");
  return {
    __esModule: true,
    default: function MockRecordingControls(props: typeof mockControls) {
      mockControls = props;
      mockIsSaving = useIsSavingHike();
      return ReactActual.createElement(Text, { testID: "recording-controls" }, props.startLabel);
    },
  };
});

jest.mock("@/api/hikes");
const mockCreateHike = jest.mocked(createHike);

const mockRefetchTrailProgress = jest.fn();
jest.mock("@/hooks/achievements/useTrailProgress", () => ({
  refetchTrailProgressAfterSave: (...args: unknown[]) => mockRefetchTrailProgress(...args),
}));

const mockRefetchAfterTrailWalk = jest.fn();
jest.mock("@/hooks/achievements/useAchievements", () => ({
  refetchAchievementsAfterTrailWalk: (...args: unknown[]) => mockRefetchAfterTrailWalk(...args),
}));

// keep-comment: three minutes northwards, each about 111 m
function segment(pointCount = 4): Segment {
  const coordinates = Array.from({ length: pointCount }, (_, i) => fix(NOW + i * 60_000, 57.72 + i * 0.001));
  return recordedSegment({ coordinates, startTime: NOW });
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

function coverage(offTrail: typeof OFF_TRAIL | null = null) {
  return {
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
  AppState.currentState = "active";
  hideDialog();
  mockRequestPermission.mockResolvedValue(permission({ granted: true }));
  mockLastKnown.mockResolvedValue(position(57.7201, 12.9401));
  mockCreateHike.mockResolvedValue({ success: true });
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

it("does not start when the position comes after the user has gone to another tab, and can be started on return", async () => {
  const fix = deferred<LocationObject>();
  mockLastKnown.mockReturnValueOnce(fix.promise);
  const { rerender } = await show();
  await pressStart();

  mockFocused = false;
  await rerender(<TrailWalkFollow trail={RYA} path={[...PATH]} isLoading={false} />);
  await act(async () => fix.resolve(position(57.7201, 12.9401)));
  expect(mockStart).not.toHaveBeenCalled();

  await pressStart();
  expect(mockStart).not.toHaveBeenCalled();

  mockFocused = true;
  await rerender(<TrailWalkFollow trail={RYA} path={[...PATH]} isLoading={false} />);
  expect(mockControls.startBusy).toBe(false);
  await pressStart();
  expect(mockStart).toHaveBeenCalledTimes(1);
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

  it.each([
    { autoSave: "waiting" as const, text: "Du har gått Rya åsar. Turen sparas av sig själv." },
    { autoSave: "saved" as const, text: "Du har gått Rya åsar. Turen är sparad." },
  ])("celebrates a $autoSave walk without promising a badge or asking for a save", async ({ autoSave, text }) => {
    const ended = walkEnded("reached");
    mockTracking = { ...ended, hike: { ...ended.hike, autoSave } };
    await show();

    expect(screen.getByText(text)).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByTestId("trail-walk-finish-done"));

    expect(mockCloseEnd).toHaveBeenCalledTimes(1);
    expect(mockCreateHike).not.toHaveBeenCalled();
  });

  it("does not celebrate another user's walk, and locks it with the reason", async () => {
    const ended = walkEnded("reached");
    mockTracking = { ...ended, hike: { ...ended.hike, autoSave: "waiting", userId: "someone-else" } };
    await show();

    expect(screen.queryByTestId("trail-walk-finish")).not.toBeOnTheScreen();
    expect(mockControls.lockedText).toBe(
      "Turen startades av någon annan på den här telefonen. Bara den personen kan spara den.",
    );
  });

  it("says that the user has arrived, without a percent or what is left", async () => {
    mockCoverage = coverage();
    mockTracking = walkEnded("closed");
    await show();

    expect(screen.getByText("Framme")).toBeOnTheScreen();
    expect(screen.queryByText("37 %")).not.toBeOnTheScreen();
    expect(screen.queryByText("kvar")).not.toBeOnTheScreen();
  });

  it("shows the percent again at a pause after the walk has gone on past the end", async () => {
    mockCoverage = coverage();
    mockTracking = walkEnded("passed");
    await show();

    expect(screen.getByText("37 %")).toBeOnTheScreen();
    expect(screen.queryByText("Framme")).not.toBeOnTheScreen();
  });

  it("celebrates once the trail's screen is in view, and takes the notification away", async () => {
    mockFocused = false;
    mockTracking = walkEnded("reached");
    const { rerender } = await show();
    expect(mockDismissNotification).not.toHaveBeenCalled();
    expect(screen.queryByTestId("trail-walk-finish")).not.toBeOnTheScreen();

    mockFocused = true;
    mockTracking = walkEnded("reached");
    await rerender(<TrailWalkFollow trail={RYA} path={PATH} isLoading={false} />);
    expect(screen.getByTestId("trail-walk-finish")).toBeOnTheScreen();
    expect(mockDismissNotification).toHaveBeenCalledTimes(1);
  });

  it("waits with the celebration and leaves the notification while the phone is in the pocket", async () => {
    const comeBack = trackAppState();
    AppState.currentState = "background";
    mockTracking = walkEnded("reached");
    await show();
    expect(screen.queryByTestId("trail-walk-finish")).not.toBeOnTheScreen();
    expect(mockDismissNotification).not.toHaveBeenCalled();

    AppState.currentState = "active";
    await comeBack();

    expect(screen.getByTestId("trail-walk-finish")).toBeOnTheScreen();
    expect(mockDismissNotification).toHaveBeenCalledTimes(1);
  });

  it("shows the trail, how far the walk was and how long it took", async () => {
    mockTracking = walkEnded("reached");
    await show();

    const dialog = within(screen.getByTestId("trail-walk-finish"));
    expect(dialog.getByTestId("trail-picture", { includeHiddenElements: true })).toBeOnTheScreen();
    expect(dialog.getByText("1.50 km")).toBeOnTheScreen();
    expect(dialog.getByText("1 min")).toBeOnTheScreen();
  });

  it("closes the celebration at a press beside it too, without starting again", async () => {
    mockTracking = walkEnded("reached");
    await show();

    await userEvent.setup().press(screen.getByTestId("trail-walk-finish-backdrop"));

    expect(mockCloseEnd).toHaveBeenCalledTimes(1);
    expect(mockStart).not.toHaveBeenCalled();
  });

  it.each([
    { trailEnd: "closed", save: { saveLabel: "Spara turen", trimsFirst: false } },
    { trailEnd: "passed", save: { saveLabel: "Spara så långt", trimsFirst: true } },
  ] as const)(
    "does not celebrate again once $trailEnd, and offers to trim only what was walked after it",
    async ({ trailEnd, save }) => {
      mockTracking = walkEnded(trailEnd);

      await show();

      expect(screen.queryByTestId("trail-walk-finish")).not.toBeOnTheScreen();
      expect(mockControls).toMatchObject(save);
    },
  );
});

it("offers to trim and save so far, keep walking or discard at a pause", async () => {
  mockTracking = walkingRya(false);

  await show();

  expect(mockControls).toMatchObject({
    discard: { label: "Släng turen", question: "Det du har gått sedan du startade sparas inte." },
    saveLabel: "Spara så långt",
    trimsFirst: true,
    resumeLabel: "Fortsätt gå",
  });
});

describe("saving the walk", () => {
  const pressSave = () => act(async () => mockControls.onSave());

  async function showStored(tracking = walkingRya(false)) {
    mockTracking = tracking;
    await mutateHikeState(() => tracking);
    return show();
  }

  const storedSegments = async () => (await readHikeState()).hike.segments.length;

  afterEach(() => clearHikeState());

  it("saves all of it under the trail's name, and says so", async () => {
    const { store } = await showStored();

    await pressSave();

    expect(mockCreateHike).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Rya åsar", trailIdentifier: "rya", duration: 180_000 }),
    );
    expect(mockCreateHike.mock.calls[0]?.[0].coordinates).toHaveLength(4);
    await waitFor(async () => expect(await storedSegments()).toBe(0));
    expect(store.get(snackbarAtom)).toMatchObject({ type: "success", message: "Turen på Rya åsar är sparad." });
  });

  it("saves only the part that was kept when it is trimmed, still under the trail's name", async () => {
    mockTracking = walkingRya(false);
    await show();

    await act(async () => mockControls.onSave([1, 2]));

    expect(mockCreateHike).toHaveBeenCalledWith(expect.objectContaining({ name: "Rya åsar", duration: 60_000 }));
    expect(mockCreateHike.mock.calls[0]?.[0].coordinates).toHaveLength(2);
  });

  it("has the badges wait for the trail's progress, so the trail counts", async () => {
    const trailFetched = Promise.resolve();
    mockRefetchTrailProgress.mockReturnValue(trailFetched);
    mockTracking = walkingRya(false);
    await show();

    await pressSave();

    expect(mockRefetchTrailProgress).toHaveBeenCalledWith(expect.anything(), {
      identifier: "rya",
      isSharedHike: false,
    });
    expect(mockRefetchAfterTrailWalk.mock.calls[0]?.[1]).toBe(trailFetched);
  });

  it("cuts a trail's name to what a walk's name can hold", async () => {
    const trail = { ...RYA, name: "Sjuhäradsleden etapp 4, Hindås till Borås centrum" };
    mockTracking = walkingRya(false);
    await renderWithProviders(<TrailWalkFollow trail={trail} path={PATH} isLoading={false} />);

    await pressSave();

    expect(mockCreateHike.mock.calls[0]?.[0].name).toBe("Sjuhäradsleden etapp 4, Hindås till Borå");
  });

  it("leaves no half emoji where the name is cut", async () => {
    const trail = { ...RYA, name: `${"a".repeat(39)}🌲 runt sjön` };
    mockTracking = walkingRya(false);
    await renderWithProviders(<TrailWalkFollow trail={trail} path={PATH} isLoading={false} />);

    await pressSave();

    expect(mockCreateHike.mock.calls[0]?.[0].name).toBe("a".repeat(39));
  });

  it("stays locked until the saved recording is cleared from the phone", async () => {
    await showStored();
    const cleared = deferred();
    const removing = jest.mocked(AsyncStorage.removeItem);
    removing.mockClear();
    removing.mockReturnValueOnce(cleared.promise);

    await pressSave();
    await drainTimers();
    expect(removing).toHaveBeenCalled();
    expect(mockIsSaving).toBe(true);

    await act(async () => cleared.resolve());
    await waitFor(() => expect(mockIsSaving).toBe(false));
  });

  it.each([
    ["has walked on", walkingRya(true), [segment()]],
    ["has walked on and paused again", walkingRya(false), [segment(), segment()]],
    ["has started another one", walkingRya(false), [recordedSegment({ startTime: NOW + 1 })]],
  ])("keeps the recording when the user %s before the save lands", async (_when, later, segments) => {
    const save = deferred<{ success: boolean }>();
    mockCreateHike.mockReturnValueOnce(save.promise);
    await showStored();
    await pressSave();

    await mutateHikeState(() => ({ ...later, hike: { ...later.hike, segments } }));
    await act(async () => save.resolve({ success: true }));
    await waitFor(() => expect(mockIsSaving).toBe(false));

    expect(await storedSegments()).toBe(segments.length);
  });

  it("keeps the walk when the save fails", async () => {
    mockCreateHike.mockRejectedValue(new Error("offline"));
    const { store } = await showStored();

    await pressSave();

    expect(await storedSegments()).toBe(1);
    expect(store.get(snackbarAtom)).toMatchObject({
      type: "error",
      message: "Turen kunde inte sparas just nu. Den ligger kvar i telefonen. Försök igen.",
    });
  });

  it("sends nothing when there is too little to save, and says so", async () => {
    const walking = walkingRya(false);
    mockTracking = { ...walking, hike: { ...walking.hike, segments: [segment(1)] } };
    const { store } = await show();

    await pressSave();

    expect(mockCreateHike).not.toHaveBeenCalled();
    expect(store.get(snackbarAtom)).toMatchObject({
      type: "error",
      message: "Turen är för kort för att sparas. Gå en bit till.",
    });
  });

  it("sends one save for two quick presses, and stays locked when the screen is opened again meanwhile", async () => {
    const answer = deferred<Awaited<ReturnType<typeof createHike>>>();
    mockCreateHike.mockReturnValue(answer.promise);
    mockTracking = walkingRya(false);
    const { rerender } = await show();

    await act(async () => {
      mockControls.onSave();
      mockControls.onSave();
    });
    expect(mockCreateHike).toHaveBeenCalledTimes(1);
    await rerender(<TrailWalkFollow key="opened again" trail={RYA} path={PATH} isLoading={false} />);
    expect(mockIsSaving).toBe(true);

    await act(async () => answer.resolve({ success: true }));
    await waitFor(() => expect(mockIsSaving).toBe(false));
  });
});

it("resets the walk from its controls", async () => {
  mockTracking = walkingRya(false);
  mockReset.mockResolvedValue(undefined);
  await show();

  await act(() => mockControls.onReset());

  expect(mockReset).toHaveBeenCalled();
});
