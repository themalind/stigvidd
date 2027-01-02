// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { deferred } from "@/test/deferred";
import { defined } from "@/test/defined";
import { createHike } from "@/api/hikes";
import { ApiError } from "@/api/core/api-error";
import { snackbarAtom } from "@/atoms/snackbar-atoms";
import SaveHikeForm from "@/components/hike/recorder/save-hike-form";
import { ActiveHike, Segment } from "@/data/types";
import { handleUnauthorized } from "@/services/keycloak-auth";
import { getByType, queryByType } from "@/test/composites";
import { renderWithProviders } from "@/test/render";
import { Slider } from "@miblanchard/react-native-slider";
import { act, screen, userEvent, waitFor } from "@testing-library/react-native";

const user = userEvent.setup();

const mockCreateHike = jest.mocked(createHike);
const mockDismissTo = jest.fn();
const mockReplace = jest.fn();
let mockCurrentRoute = "user/create-hike";

jest.mock("@/api/hikes");

jest.mock("expo-router", () => ({
  router: {
    dismissTo: (...args: unknown[]) => mockDismissTo(...args),
    replace: (...args: unknown[]) => mockReplace(...args),
  },
  useNavigationContainerRef: () => ({
    getRootState: () => ({ index: 0, routes: [{ name: "(tabs)", state: { routes: [{ name: mockCurrentRoute }] } }] }),
  }),
}));

const mockRefetchAchievements = jest.fn();
jest.mock("@/hooks/achievements/useAchievements", () => ({
  refetchAchievementsAfterSave: (...args: unknown[]) => mockRefetchAchievements(...args),
}));

const mockRefetchUnseen = jest.fn();
jest.mock("@/hooks/achievements/unseen-badges", () => ({
  refetchUnseenBadgesAfterSave: (...args: unknown[]) => mockRefetchUnseen(...args),
}));

jest.mock("@/services/keycloak-auth", () => ({
  ...jest.requireActual("@/services/keycloak-auth"),
  handleUnauthorized: jest.fn(),
}));

const mockHandleUnauthorized = jest.mocked(handleUnauthorized);

const onDismiss = jest.fn();
const onSaveSuccess = jest.fn();

// keep-comment: a walk northwards, one point per minute, each about 111 m from the last
function segment(pointCount: number, startTime = 1_700_000_000_000): Segment {
  const coordinates = Array.from({ length: pointCount }, (_, i) => ({
    data: { latitude: 57.72 + i * 0.001, longitude: 12.94 },
    timeStamp: startTime + i * 60_000,
  }));
  return { coordinates, distance: 0, startTime, endTime: startTime + (pointCount - 1) * 60_000 };
}

function hike(segments: Segment[] = [segment(6)]): ActiveHike {
  return { segments, totalDistance: 0, totalTime: 0 };
}

function show(active: ActiveHike = hike()) {
  return renderWithProviders(<SaveHikeForm hike={active} onDismiss={onDismiss} onSaveSuccess={onSaveSuccess} />);
}

function nameField() {
  return screen.getByTestId("save-hike-name");
}

// keep-comment: the trim control has no testID, so it is reached by type; its loose defaultProps need the cast
function trimSlider() {
  return getByType(Slider);
}

async function save() {
  await user.press(screen.getByText("Spara"));
}

beforeEach(() => {
  mockCurrentRoute = "user/create-hike";
  mockCreateHike.mockResolvedValue({ success: true });
  mockRefetchAchievements.mockResolvedValue(undefined);
});

it("has the badges and the new ones fetched once any walk is saved, so its km show and its badges are celebrated", async () => {
  await show();
  await user.type(nameField(), "Kvällstur");
  await save();

  expect(mockRefetchAchievements).toHaveBeenCalledTimes(1);
  expect(mockRefetchUnseen).toHaveBeenCalledTimes(1);
});

it("has nothing fetched again when the save fails", async () => {
  mockCreateHike.mockRejectedValue(new Error("nere"));
  await show();
  await user.type(nameField(), "Kvällstur");
  await save();

  expect(mockRefetchAchievements).not.toHaveBeenCalled();
  expect(mockRefetchUnseen).not.toHaveBeenCalled();
});

it("saves the walk under the name it was given", async () => {
  await show();

  await user.type(nameField(), "Kvällspromenad");
  await save();

  expect(mockCreateHike).toHaveBeenCalledWith(
    expect.objectContaining({ name: "Kvällspromenad", coordinates: expect.any(Array) }),
  );
});

it("asks only for the trim when the recording has its name, and hands over what was kept", async () => {
  const onSave = jest.fn();
  await renderWithProviders(
    <SaveHikeForm hike={hike()} onDismiss={onDismiss} onSaveSuccess={onSaveSuccess} onSave={onSave} />,
  );
  expect(screen.queryByTestId("save-hike-name")).not.toBeOnTheScreen();

  await act(async () => trimSlider().props.onValueChange([1, 3]));
  await save();

  expect(onSave.mock.calls).toEqual([[[1, 3]]]);
  expect(mockCreateHike).not.toHaveBeenCalled();
});

it("stays locked after a save until the recording is cleared from the phone", async () => {
  const cleared = deferred();
  onSaveSuccess.mockReturnValue(cleared.promise);
  await show();
  await user.type(nameField(), "Kvällspromenad");

  await save();
  expect(onSaveSuccess).toHaveBeenCalledTimes(1);
  expect(screen.getByTestId("save-hike-submit")).toBeDisabled();

  await act(async () => cleared.resolve());
  await waitFor(() => expect(screen.getByTestId("save-hike-submit")).toBeEnabled());
});

it("sends no trail with a plain recording", async () => {
  await show();

  await user.type(nameField(), "Kvällspromenad");
  await save();

  expect(mockCreateHike.mock.calls[0]?.[0]).toHaveProperty("trailIdentifier", undefined);
});

// keep-comment: a save can land although its answer is lost, so saving again must be seen as a retry
it("sends the same key when the form is reopened after a failed save", async () => {
  mockCreateHike.mockRejectedValue(new Error("offline"));
  const active = hike();
  const first = await show(active);
  await user.type(nameField(), "Kvällspromenad");
  await save();
  await first.unmount();

  await show(active);
  await user.type(nameField(), "Kvällspromenad");
  await save();

  const [firstKey, secondKey] = mockCreateHike.mock.calls.map(([request]) => request.clientRequestId);
  expect(firstKey).toEqual(expect.any(String));
  expect(secondKey).toBe(firstKey);
});

// keep-comment: the field defaults to "", so an untouched form is "too short", never "missing"
it("refuses a name shorter than three characters, empty included", async () => {
  await show();

  await save();
  expect(screen.getByText("Namnet är för kort. Minst 3 tecken")).toBeOnTheScreen();
  expect(mockCreateHike).not.toHaveBeenCalled();

  await user.type(nameField(), "Ab");
  await save();
  expect(screen.getByText("Namnet är för kort. Minst 3 tecken")).toBeOnTheScreen();
  expect(mockCreateHike).not.toHaveBeenCalled();
});

it("goes to the saved walks once the save lands", async () => {
  await show();

  await user.type(nameField(), "Kvällspromenad");
  await save();

  expect(onSaveSuccess).toHaveBeenCalled();
  expect(onDismiss).toHaveBeenCalled();
  expect(mockDismissTo).toHaveBeenCalledWith("/(tabs)/(profile-stack)/user/my-hikes");
  expect(mockReplace).not.toHaveBeenCalled();
});

// dismissTo is dropped when it comes from another tab.
it("still opens the saved walks when the user has left for another tab while it saved", async () => {
  await show();
  await user.type(nameField(), "Kvällspromenad");
  mockCurrentRoute = "index";

  await save();

  expect(mockReplace).toHaveBeenCalledWith("/(tabs)/(profile-stack)/user/my-hikes");
  expect(mockDismissTo).not.toHaveBeenCalled();
});

it("keeps the form open and says so when the save fails", async () => {
  mockCreateHike.mockRejectedValue(new Error("500"));
  const { store } = await show();

  await user.type(nameField(), "Kvällspromenad");
  await save();

  expect(store.get(snackbarAtom)).toMatchObject({
    type: "error",
    message: "Turen kunde inte sparas just nu. Den ligger kvar i telefonen. Försök igen.",
  });
  expect(mockDismissTo).not.toHaveBeenCalled();
  expect(mockReplace).not.toHaveBeenCalled();
  expect(onSaveSuccess).not.toHaveBeenCalled();
});

it("saves on a second try when the first is refused with 401 and the token refreshes", async () => {
  mockCreateHike.mockRejectedValueOnce(new ApiError("expired", 401)).mockResolvedValue({ success: true });
  mockHandleUnauthorized.mockResolvedValue("refreshed");
  await show();

  await user.type(nameField(), "Kvällspromenad");
  await save();

  expect(mockCreateHike).toHaveBeenCalledTimes(2);
  expect(onSaveSuccess).toHaveBeenCalled();
});

it("keeps the recording and asks for a new login when the 401 cannot be refreshed away", async () => {
  mockCreateHike.mockRejectedValue(new ApiError("expired", 401));
  mockHandleUnauthorized.mockResolvedValue("expired");
  const { store } = await show();

  await user.type(nameField(), "Kvällspromenad");
  await save();

  expect(store.get(snackbarAtom)).toMatchObject({
    type: "error",
    message: "Du behöver logga in igen för att spara. Turen ligger kvar i telefonen.",
  });
  expect(onSaveSuccess).not.toHaveBeenCalled();
});

it("recomputes the figures from the kept window and saves those", async () => {
  await show(hike([segment(6)]));

  const full = screen.getByText(/km|m$/).props.children;

  await act(() => trimSlider().props.onValueChange([0, 2]));
  const trimmed = screen.getByText(/km|m$/).props.children;
  expect(trimmed).not.toEqual(full);
  // keep-comment: two minutes of the six-minute recording are left
  expect(screen.getByText("00:02:00")).toBeOnTheScreen();

  await user.type(nameField(), "Kvällspromenad");
  await save();

  expect(mockCreateHike).toHaveBeenCalledWith(expect.objectContaining({ duration: 120_000 }));
  expect(mockCreateHike.mock.calls[0]?.[0].coordinates).toHaveLength(3);
});

it("saves each kept point's time and segment, and the phone's UTC offset", async () => {
  await show(hike([segment(3)]));

  await user.type(nameField(), "Kvällspromenad");
  await save();

  const [request] = defined(mockCreateHike.mock.calls[0], "the save request");
  expect(request.coordinates.map((p) => [p.time, p.segment])).toEqual([
    [1_700_000_000_000, 0],
    [1_700_000_060_000, 0],
    [1_700_000_120_000, 0],
  ]);
  expect(request.utcOffsetMinutes).toBe(-new Date(1_700_000_000_000).getTimezoneOffset());
});

it("takes the ends in either order, so a dragged-past thumb still trims", async () => {
  await show(hike([segment(6)]));

  await act(() => trimSlider().props.onValueChange([4, 1]));

  expect(screen.getByText("00:03:00")).toBeOnTheScreen();
});

// keep-comment: the backend rejects a hike with no distance or duration, so the form says so first
it("blocks the save while the trim leaves nothing to save", async () => {
  await show(hike([segment(6)]));

  await act(() => trimSlider().props.onValueChange([2, 2]));

  expect(screen.getByText("Den valda rutten är för kort för att sparas. Justera trimningen.")).toBeOnTheScreen();
  await user.type(nameField(), "Kvällspromenad");
  await save();
  expect(mockCreateHike).not.toHaveBeenCalled();
});

it("offers no trim control for a route too short to trim", async () => {
  await show(hike([segment(2)]));

  expect(screen.queryByText("Trimma rutt")).not.toBeOnTheScreen();
  expect(queryByType(Slider)).toBeNull();
});

it("draws the kept route on top of the full one", async () => {
  await show(hike([segment(6)]));

  const layers = screen.queryAllByTestId("maplibre-Layer").map((node) => node.props.id);
  expect(layers).toContain("save-hike-route-full-line");
  expect(layers).toContain("save-hike-route-kept-line");

  await act(() => trimSlider().props.onValueChange([2, 2]));

  const afterTrim = screen.queryAllByTestId("maplibre-Layer").map((node) => node.props.id);
  expect(afterTrim).toContain("save-hike-route-full-line");
  expect(afterTrim).not.toContain("save-hike-route-kept-line");
});
