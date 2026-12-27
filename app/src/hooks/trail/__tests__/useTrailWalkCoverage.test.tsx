// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { trailProgress } from "@/test/fixtures/achievement";
import { getAchievementSettings, getTrailProgress } from "@/api/achievements";
import { getCoordinatesByTrailIdentifier } from "@/api/trails";
import { LatLng } from "@/data/types";
import { useTrailWalkCoverage } from "@/hooks/trail/useTrailWalkCoverage";
import { drainTimers, settle } from "@/test/flush";
import { renderWithProviders } from "@/test/render";
import { screen, waitFor } from "@testing-library/react-native";
import { Text } from "react-native";

const mockGetCoordinates = jest.mocked(getCoordinatesByTrailIdentifier);
const mockGetProgress = jest.mocked(getTrailProgress);
const mockGetSettings = jest.mocked(getAchievementSettings);

jest.mock("@/api/trails");

jest.mock("@/api/achievements");

jest.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ isAuthenticated: true }),
}));

// keep-comment: a straight trail northwards, a point every 0.0001° (about 11 m), so no step reads as a GPS jump
function north(from: number, to: number): LatLng[] {
  return Array.from({ length: Math.round((to - from) * 10_000) + 1 }, (_, i) => ({
    latitude: 57.7 + from + i / 10_000,
    longitude: 12.9,
  }));
}

const TRAIL = north(0, 0.01);
const FIRST_HALF = north(0, 0.005);
const SECOND_HALF = north(0.005, 0.01);

function progress(coveredParts: LatLng[][] = []) {
  return trailProgress({ coveredParts });
}

function Probe({ walk }: { walk: LatLng[][] }) {
  const coverage = useTrailWalkCoverage("rya", walk);
  return (
    <>
      <Text testID="coverage">{coverage ? `${coverage.percent}|${coverage.offTrail === null}` : "none"}</Text>
      <Text testID="finished">{String(coverage?.finished)}</Text>
    </>
  );
}

function shown() {
  return screen.getByTestId("coverage").props.children as string;
}

function percent() {
  return Number(shown().split("|")[0]);
}

beforeEach(() => {
  mockGetCoordinates.mockResolvedValue({ coordinates: JSON.stringify(TRAIL) });
  mockGetSettings.mockResolvedValue({ enabled: true });
  mockGetProgress.mockResolvedValue(progress());
});

describe("useTrailWalkCoverage", () => {
  it("is nothing with achievements off, and asks for no progress", async () => {
    mockGetSettings.mockResolvedValue({ enabled: false });

    await renderWithProviders(<Probe walk={[FIRST_HALF]} />);
    await drainTimers();

    expect(shown()).toBe("none");
    expect(mockGetProgress).not.toHaveBeenCalled();
  });

  it("is nothing until the progress has loaded", async () => {
    mockGetProgress.mockReturnValue(new Promise(() => {}));

    await renderWithProviders(<Probe walk={[FIRST_HALF]} />);
    await settle();

    expect(shown()).toBe("none");
  });

  it("measures the walk against the trail", async () => {
    await renderWithProviders(<Probe walk={[FIRST_HALF]} />);
    await waitFor(() => expect(shown()).not.toBe("none"));

    expect(percent()).toBeGreaterThan(45);
    expect(percent()).toBeLessThan(55);
    expect(shown().endsWith("|true")).toBe(true);
  });

  it("adds the walk to what this lap has already covered", async () => {
    mockGetProgress.mockResolvedValue(progress([SECOND_HALF]));

    await renderWithProviders(<Probe walk={[FIRST_HALF]} />);
    await waitFor(() => expect(shown()).not.toBe("none"));

    expect(percent()).toBeGreaterThan(99);
  });

  it("follows the walk as it grows", async () => {
    const { rerender } = await renderWithProviders(<Probe walk={[]} />);
    await waitFor(() => expect(shown()).not.toBe("none"));
    expect(percent()).toBe(0);

    await rerender(<Probe walk={[FIRST_HALF]} />);
    await waitFor(() => expect(percent()).toBeGreaterThan(0));

    expect(percent()).toBeGreaterThan(45);
  });

  it.each([
    { walked: "the whole trail", walk: [TRAIL], stored: [], finished: "true" },
    { walked: "the rest of a trail begun before", walk: [SECOND_HALF], stored: [FIRST_HALF], finished: "true" },
    { walked: "half the trail and back to the start", walk: [FIRST_HALF, north(0, 0)], stored: [], finished: "false" },
    { walked: "over 90 % but not to the end", walk: [north(0, 0.0093)], stored: [], finished: "false" },
  ])("is finished: $finished after $walked", async ({ walk, stored, finished }) => {
    mockGetProgress.mockResolvedValue(progress(stored));

    await renderWithProviders(<Probe walk={walk} />);
    await waitFor(() => expect(shown()).not.toBe("none"));

    expect(screen.getByTestId("finished")).toHaveTextContent(finished);
  });
});
