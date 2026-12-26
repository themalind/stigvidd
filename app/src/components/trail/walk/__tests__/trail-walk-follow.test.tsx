// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import TrailWalkFollow from "@/components/trail/walk/trail-walk-follow";
import { ActiveHike, Segment, WalkedTrail } from "@/data/types";
import { renderWithProviders } from "@/test/render";
import { act, screen } from "@testing-library/react-native";
import { ReactNode } from "react";

const mockStart = jest.fn();
const mockStop = jest.fn();
const mockReset = jest.fn();
let mockTracking: { isTracking: boolean; hike: ActiveHike; currentSegment: Segment | null };
let mockCoverage: unknown = null;
let mockControls: { startLabel: string; onStart: () => void; onResume: () => void; onReset: () => Promise<void> };

jest.mock("@/services/use-location-tracking", () => ({
  useLocationTracking: () => ({
    ...mockTracking,
    startTracking: mockStart,
    stopTracking: mockStop,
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

function show() {
  return renderWithProviders(<TrailWalkFollow trail={RYA} path={[]} isLoading={false} />);
}

beforeEach(() => {
  mockTracking = idle();
  mockCoverage = null;
});

it("offers to start the walk, with no state to show yet", async () => {
  await show();

  expect(screen.getByTestId("recording-controls")).toHaveTextContent("Gå leden");
  expect(screen.getByText(/räknas till dina achievements/)).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Så funkar achievements" })).toBeOnTheScreen();
  expect(screen.queryByTestId("trail-walk-header")).not.toBeOnTheScreen();
});

it("starts a walk of this trail, and resumes without restarting it", async () => {
  await show();

  await act(async () => mockControls.onStart());
  await act(async () => mockControls.onResume());

  expect(mockStart).toHaveBeenNthCalledWith(1, RYA);
  expect(mockStart).toHaveBeenNthCalledWith(2);
});

it("shows the walk's state and draws the walked parts as map positions", async () => {
  mockTracking = walkingRya();
  mockCoverage = coverage();

  await show();

  expect(screen.getByText("Gå leden · spelar in")).toBeOnTheScreen();
  expect(screen.queryByText(/räknas till dina achievements/)).not.toBeOnTheScreen();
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

it("resets the walk from its controls", async () => {
  mockTracking = walkingRya(false);
  mockReset.mockResolvedValue(undefined);
  await show();

  await act(() => mockControls.onReset());

  expect(mockReset).toHaveBeenCalled();
});
