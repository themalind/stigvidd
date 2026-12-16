// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { deferred } from "@/test/deferred";
import { trailShortInfo } from "@/test/fixtures/trail";
import { getAllTrails } from "@/api/trails";
import AdventureCard from "@/components/home/adventure-card";
import { AppDarkTheme, AppDefaultTheme } from "@/constants/theme";
import { TrailShortInfoResponse } from "@/data/types";
import { UserLocation } from "@/hooks/location/useUserLocation";
import { getAllByType } from "@/test/composites";
import { defined } from "@/test/defined";
import { settle } from "@/test/flush";
import { renderWithProviders } from "@/test/render";
import { act, screen, userEvent, waitFor } from "@testing-library/react-native";
import { Image } from "expo-image";

const user = userEvent.setup();

const mockGetAllTrails = jest.mocked(getAllTrails);
const mockNavigate = jest.fn();
let mockLocation: UserLocation | null = null;

jest.mock("@/api/trails");

jest.mock("expo-router", () => ({
  router: { navigate: (...args: unknown[]) => mockNavigate(...args) },
}));

jest.mock("@/hooks/location/useUserLocation", () => ({
  useRealUserLocation: () => mockLocation,
}));

// The reveal has its own suite, and its card fetch is not this component's business.
jest.mock("@/hooks/trail/useTrailCard", () => ({
  useTrailCard: () => ({ card: null, isLoading: false }),
}));

// The filter sheet has its own suite; this stub records its props and exposes its callbacks.
type ModalProps = {
  visible: boolean;
  title?: string;
  showSort?: boolean;
  cities: string[];
  classifications: number[];
  hasLocation: boolean;
  onClose: () => void;
  onUpdateFilter: (key: string, value: unknown) => void;
  onUpdateLengthFilter: (min: number, max: number) => void;
  onClearFilters: () => void;
};
const mockModal: { props: ModalProps | null } = { props: null };

jest.mock("@/components/trail/trail-list/trail-filter-modal", () => {
  const { View } = jest.requireActual("react-native");
  const ReactActual = jest.requireActual("react");
  return {
    TrailFilterModal: (props: ModalProps) => {
      mockModal.props = props;
      return props.visible ? ReactActual.createElement(View, { testID: "filter-modal" }) : null;
    },
  };
});

const TRAILS = [
  trailShortInfo(),
  trailShortInfo({ identifier: "t-2", name: "Kypesjön runt", trailLength: 5.2, city: "Borås" }),
  trailShortInfo({ identifier: "t-3", name: "Rya åsar", trailLength: 12.5, city: "Sandared", classification: 2 }),
];

type AppTheme = typeof AppDefaultTheme | typeof AppDarkTheme;

function show(theme: AppTheme = AppDefaultTheme) {
  return renderWithProviders(<AdventureCard />, { theme });
}

// The trail list has to land before the button does anything, and the pitch renders before
// the query resolves, so the sheet's city list is the signal.
async function showLoaded(theme: AppTheme = AppDefaultTheme) {
  await show(theme);
  await waitFor(() => expect(mockModal.props?.cities.length ?? 0).toBeGreaterThan(0));
}

beforeEach(() => {
  mockModal.props = null;
  mockLocation = null;
  mockGetAllTrails.mockResolvedValue(TRAILS);
  // Pins the draw; pick-random-trail.test.ts covers the draw itself.
  jest.spyOn(Math, "random").mockReturnValue(0);
});

describe("AdventureCard", () => {
  it("pitches the draw before anything is drawn", async () => {
    await showLoaded();

    expect(screen.getByText("Känner du dig äventyrlig?")).toBeOnTheScreen();
    expect(screen.getByText("Låt Stigvidd välja en promenad åt dig.")).toBeOnTheScreen();
    expect(screen.getByText("Jag känner mig äventyrlig")).toBeOnTheScreen();
    expect(screen.getByTestId("adventure-filter-summary")).toHaveTextContent("Alla leder");
    expect(screen.queryByTestId("adventure-reveal")).not.toBeOnTheScreen();
  });

  it("carries the pitch on a photo, and gives the drawn trail the space instead", async () => {
    await showLoaded();

    expect(screen.getByTestId("adventure-hero")).toBeOnTheScreen();
    // The bundled cover, not a remote one, so the pitch renders offline.
    expect(getAllByType(Image)[0]?.props.source).not.toEqual({ uri: expect.anything() });

    await user.press(screen.getByRole("button", { name: "Jag känner mig äventyrlig" }));

    expect(screen.queryByTestId("adventure-hero")).not.toBeOnTheScreen();
  });

  it("clears the filters from the card, without opening the sheet", async () => {
    await showLoaded();
    expect(screen.queryByTestId("adventure-clear-filters")).not.toBeOnTheScreen();

    await act(async () => defined(mockModal.props, "the filter modal").onUpdateFilter("city", "Sandared"));
    expect(screen.getByTestId("adventure-filter-summary")).toHaveTextContent("1 filter");

    await user.press(screen.getByRole("button", { name: "Rensa filter" }));

    expect(screen.getByTestId("adventure-filter-summary")).toHaveTextContent("Alla leder");
    expect(screen.queryByTestId("adventure-clear-filters")).not.toBeOnTheScreen();
    // The sheet was never opened, so this is the card's own control.
    expect(screen.queryByTestId("filter-modal")).not.toBeOnTheScreen();
  });

  it("keeps the filters reachable beside a drawn trail", async () => {
    await showLoaded();
    await act(async () => defined(mockModal.props, "the filter modal").onUpdateFilter("city", "Sandared"));

    await user.press(screen.getByRole("button", { name: "Jag känner mig äventyrlig" }));

    expect(screen.getByText("Rya åsar")).toBeOnTheScreen();
    expect(screen.getByTestId("adventure-filter-button")).toBeOnTheScreen();
    expect(screen.getByTestId("adventure-clear-filters")).toBeOnTheScreen();
  });

  it("cannot be pressed before the trail list lands", async () => {
    const trails = deferred<TrailShortInfoResponse[]>();
    mockGetAllTrails.mockReturnValue(trails.promise);
    await show();
    await settle();

    expect(screen.getByTestId("adventure-roll")).toBeDisabled();

    // Landed before the test returns — a promise still in flight keeps the worker alive.
    await act(async () => trails.resolve(TRAILS));
  });

  it("draws a trail and swaps the pitch for the result", async () => {
    await showLoaded();

    await user.press(screen.getByRole("button", { name: "Jag känner mig äventyrlig" }));

    expect(screen.getByText("Din promenad blev…")).toBeOnTheScreen();
    expect(screen.getByText("Kvarnstigen")).toBeOnTheScreen();
    expect(screen.queryByText("Känner du dig äventyrlig?")).not.toBeOnTheScreen();
    expect(screen.queryByTestId("adventure-roll")).not.toBeOnTheScreen();
  });

  it("never re-draws the trail already showing", async () => {
    await showLoaded();

    await user.press(screen.getByRole("button", { name: "Jag känner mig äventyrlig" }));
    expect(screen.getByText("Kvarnstigen")).toBeOnTheScreen();

    // Math.random is pinned to 0, so without the exclusion this lands on Kvarnstigen again.
    await user.press(screen.getByRole("button", { name: "Slumpa igen" }));

    expect(screen.getByText("Kypesjön runt")).toBeOnTheScreen();
    expect(screen.queryByText("Kvarnstigen")).not.toBeOnTheScreen();
  });

  it("opens the drawn trail on the home stack", async () => {
    await showLoaded();
    await user.press(screen.getByRole("button", { name: "Jag känner mig äventyrlig" }));

    await user.press(screen.getByRole("button", { name: "Visa leden" }));

    expect(mockNavigate).toHaveBeenCalledWith({
      pathname: "/(tabs)/(home)/trail/[identifier]",
      params: { identifier: "t-1" },
    });
  });

  it("hands the filter sheet the trail list's cities and difficulties, without sorting", async () => {
    await showLoaded();

    await user.press(screen.getByRole("button", { name: "Filter" }));

    expect(screen.getByTestId("filter-modal")).toBeOnTheScreen();
    expect(mockModal.props?.cities).toEqual(["Borås", "Sandared"]);
    expect(mockModal.props?.classifications).toEqual([1, 2]);
    // A draw of one has no order, so the sheet hides sort and titles itself "Filter".
    expect(mockModal.props?.showSort).toBe(false);
    expect(mockModal.props?.title).toBe("Filter");
    expect(mockModal.props?.hasLocation).toBe(false);
  });

  it("offers the near-me filter only with a real position", async () => {
    mockLocation = { latitude: 57.65, longitude: 13.02 } as UserLocation;
    await showLoaded();

    await user.press(screen.getByRole("button", { name: "Filter" }));

    expect(mockModal.props?.hasLocation).toBe(true);
  });

  it("counts the active filters, treating a length range as one", async () => {
    await showLoaded();

    await act(async () => defined(mockModal.props, "the filter modal").onUpdateFilter("city", "Borås"));
    expect(screen.getByTestId("adventure-filter-summary")).toHaveTextContent("1 filter");

    await act(async () => defined(mockModal.props, "the filter modal").onUpdateLengthFilter(4, 11));
    expect(screen.getByTestId("adventure-filter-summary")).toHaveTextContent("2 filter");
  });

  it("draws only from the filtered trails", async () => {
    await showLoaded();

    await act(async () => defined(mockModal.props, "the filter modal").onUpdateFilter("city", "Sandared"));
    await user.press(screen.getByRole("button", { name: "Jag känner mig äventyrlig" }));

    expect(screen.getByText("Rya åsar")).toBeOnTheScreen();
  });

  it("says so when the filters match nothing, and clears them on request", async () => {
    await showLoaded();

    await act(async () => defined(mockModal.props, "the filter modal").onUpdateLengthFilter(100, 150));

    expect(screen.getByTestId("adventure-no-match")).toBeOnTheScreen();
    expect(screen.queryByTestId("adventure-roll")).not.toBeOnTheScreen();

    await user.press(screen.getByRole("button", { name: "Rensa filter" }));

    expect(screen.queryByTestId("adventure-no-match")).not.toBeOnTheScreen();
    expect(screen.getByTestId("adventure-roll")).toBeOnTheScreen();
    expect(screen.getByTestId("adventure-filter-summary")).toHaveTextContent("Alla leder");
  });

  it("drops a drawn trail the filters no longer allow", async () => {
    await showLoaded();
    await user.press(screen.getByRole("button", { name: "Jag känner mig äventyrlig" }));
    expect(screen.getByText("Kvarnstigen")).toBeOnTheScreen();

    // Kvarnstigen is in Borås, so this filter excludes what is on screen.
    await act(async () => defined(mockModal.props, "the filter modal").onUpdateFilter("city", "Sandared"));

    expect(screen.queryByText("Kvarnstigen")).not.toBeOnTheScreen();
    expect(screen.getByTestId("adventure-roll")).toBeOnTheScreen();
    expect(screen.getByText("Känner du dig äventyrlig?")).toBeOnTheScreen();
  });

  it("draws its surfaces from the theme in both modes", async () => {
    await showLoaded();
    expect(screen.getByTestId("adventure-roll")).toHaveStyle({
      backgroundColor: AppDefaultTheme.colors.primary,
    });

    await screen.unmount();
    await showLoaded(AppDarkTheme);
    expect(screen.getByTestId("adventure-roll")).toHaveStyle({
      backgroundColor: AppDarkTheme.colors.primary,
    });
  });
});
