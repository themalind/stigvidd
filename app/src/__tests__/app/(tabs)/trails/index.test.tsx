// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { trailShortInfo } from "@/test/fixtures/trail";
import { getAreas } from "@/api/areas";
import { getAllTrails } from "@/api/trails";
import { drainTimers } from "@/test/flush";
import TrailsScreen from "@/app/(tabs)/trails/index";
import { trailListSourceAtom } from "@/atoms/trail-list-atoms";
import { AppDarkTheme, AppDefaultTheme } from "@/constants/theme";
import { TrailShortInfoResponse } from "@/data/types";
import { UserLocation } from "@/hooks/location/useUserLocation";
import { BACK_TO_TOP_OFFSET } from "@/hooks/useBackToTop";
import { getAllByType, queryByType } from "@/test/composites";
import { deferred } from "@/test/deferred";
import { defined } from "@/test/defined";
import { renderWithProviders } from "@/test/render";
import { act, fireEvent, screen, userEvent, waitFor } from "@testing-library/react-native";
import { Image } from "expo-image";
import { ActivityIndicator, FlatList } from "react-native";

const user = userEvent.setup();

const mockGetAllTrails = jest.mocked(getAllTrails);
const mockNavigate = jest.fn();
let mockLocation: UserLocation | null = null;

jest.mock("@/api/trails");

const mockGetAreas = jest.mocked(getAreas);
jest.mock("@/api/areas");

jest.mock("expo-router", () => ({
  router: { navigate: (...args: unknown[]) => mockNavigate(...args) },
}));

jest.mock("@/hooks/location/useUserLocation", () => ({
  useRealUserLocation: () => mockLocation,
  useUserLocation: () => ({ data: undefined, isPending: false }),
}));

// The filter sheet has its own suite; this stub covers the wiring — what the screen hands it,
// and what it does with what comes back.
type ModalProps = {
  visible: boolean;
  cities: string[];
  classifications: number[];
  hasLocation: boolean;
  onClose: () => void;
  onUpdateFilter: (key: string, value: unknown) => void;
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

const TRAILS: TrailShortInfoResponse[] = [
  trailShortInfo({ identifier: "t-1", name: "Kvarnstigen", city: "Borås", trailLength: 4.2, classification: 1 }),
  trailShortInfo({
    identifier: "t-2",
    name: "Åsundens strandstig",
    city: "Ulricehamn",
    trailLength: 9.1,
    classification: 2,
  }),
  trailShortInfo({
    identifier: "t-3",
    name: "Gäsenestigen",
    city: "Borås",
    trailLength: 1.5,
    classification: 0,
    accessibility: true,
  }),
];

async function show(
  trails: TrailShortInfoResponse[] = TRAILS,
  { theme = AppDefaultTheme }: { theme?: typeof AppDefaultTheme | typeof AppDarkTheme } = {},
) {
  mockGetAllTrails.mockResolvedValue(trails);
  const rendered = await renderWithProviders(<TrailsScreen />, { theme });
  await screen.findByTestId("trails-screen");
  return rendered;
}

async function search(text: string) {
  await user.type(screen.getByPlaceholderText("Sök efter led eller ort..."), text);
}

// There is no layout to scroll, so the screen's scroll position arrives through onScroll.
async function scrollTo(y: number) {
  await fireEvent.scroll(screen.getByTestId("trail-list"), {
    nativeEvent: {
      contentOffset: { y },
      contentSize: { height: 2000, width: 390 },
      layoutMeasurement: { height: 800, width: 390 },
    },
  });
}

// A fetch the test lands itself: the promise for the API mock, and the resolver to call after
// asserting the in-flight state.
function refreshControl() {
  return screen.getByTestId("trail-list").props.refreshControl;
}

beforeEach(() => {
  mockModal.props = null;
  mockLocation = null;
});

it("shows a spinner and nothing else until the trails are in", async () => {
  const loading = deferred<TrailShortInfoResponse[]>();
  mockGetAllTrails.mockReturnValue(loading.promise);
  await renderWithProviders(<TrailsScreen />);

  expect(screen.queryByTestId("trails-screen")).not.toBeOnTheScreen();
  expect(queryByType(ActivityIndicator)).not.toBeNull();

  // A query still in flight when the worker finishes keeps the Jest process alive, so the fetch
  // lands before the test ends.
  await act(async () => loading.resolve(TRAILS));
});

it("offers a retry instead of an empty list when the trails cannot be fetched", async () => {
  mockGetAllTrails.mockRejectedValue(new Error("network"));
  await renderWithProviders(<TrailsScreen />);
  await screen.findByText("Försök igen");

  expect(screen.queryByTestId("trail-list")).not.toBeOnTheScreen();

  mockGetAllTrails.mockResolvedValue(TRAILS);
  await user.press(screen.getByText("Försök igen"));
  await screen.findByTestId("trails-screen");

  expect(screen.getByText("Kvarnstigen")).toBeOnTheScreen();
});

it("lists every trail with its place and length", async () => {
  await show();

  expect(screen.getByText("Kvarnstigen")).toBeOnTheScreen();
  expect(screen.getByText("Åsundens strandstig")).toBeOnTheScreen();
  expect(screen.getByText("Gäsenestigen")).toBeOnTheScreen();
  expect(screen.getByText("Ulricehamn")).toBeOnTheScreen();
  expect(screen.getByText("9.1 km")).toBeOnTheScreen();
});

// The list is sorted by name from the start, whatever order the API answers in.
it("opens sorted by name", async () => {
  await show([
    trailShortInfo({ identifier: "t-1", name: "Ödsmål" }),
    trailShortInfo({ identifier: "t-2", name: "Aspen" }),
    trailShortInfo({ identifier: "t-3", name: "Kvarnstigen" }),
  ]);

  const names = screen.getByTestId("trail-list").props.data.map((item: TrailShortInfoResponse) => item.name);
  expect(names).toEqual(["Aspen", "Kvarnstigen", "Ödsmål"]);
});

it("opens the trail that was pressed", async () => {
  await show();

  await user.press(screen.getByText("Åsundens strandstig"));

  expect(mockNavigate).toHaveBeenCalledWith({
    pathname: "/(tabs)/trails/trail/[identifier]",
    params: { identifier: "t-2" },
  });
});

it("narrows the list to the trails whose name matches the search", async () => {
  await show();

  await search("kvarn");

  expect(screen.getByText("Kvarnstigen")).toBeOnTheScreen();
  expect(screen.queryByText("Åsundens strandstig")).not.toBeOnTheScreen();
});

// Searching for a place is the same box: "Borås" is a search, not a filter.
it("searches the place as well as the name", async () => {
  await show();

  await search("ulricehamn");

  expect(screen.getByText("Åsundens strandstig")).toBeOnTheScreen();
  expect(screen.queryByText("Kvarnstigen")).not.toBeOnTheScreen();
});

it("says so rather than showing an empty list when nothing matches", async () => {
  await show();

  await search("finns inte");

  expect(screen.getByText("Inga leder hittades")).toBeOnTheScreen();
  expect(screen.getByText("Prova att ändra dina filter")).toBeOnTheScreen();
});

it("counts what is shown against what there is", async () => {
  await show();
  expect(screen.getByText("Visar 3 av 3 leder")).toBeOnTheScreen();

  await search("kvarn");

  expect(screen.getByText("Visar 1 av 3 leder")).toBeOnTheScreen();
});

// "leder" for three, "led" for one: the counter is pluralised on the total.
it("uses the singular for a single trail", async () => {
  await show([trailShortInfo()]);

  expect(screen.getByText("Visar 1 av 1 led")).toBeOnTheScreen();
});

it("keeps the clear-filters link out of the way until something is filtered", async () => {
  await show();

  expect(screen.queryByTestId("trails-clear-filters")).not.toBeOnTheScreen();

  await search("kvarn");

  expect(screen.getByTestId("trails-clear-filters")).toBeOnTheScreen();
});

it("offers to clear once a filter has been set in the sheet", async () => {
  await show();

  await act(() => defined(mockModal.props, "the filter modal").onUpdateFilter("city", "Borås"));

  expect(screen.getByTestId("trails-clear-filters")).toBeOnTheScreen();
  expect(screen.queryByText("Åsundens strandstig")).not.toBeOnTheScreen();
});

it("clears the search and the filters together", async () => {
  await show();
  await search("kvarn");
  await act(() => defined(mockModal.props, "the filter modal").onUpdateFilter("city", "Borås"));

  await user.press(screen.getByRole("button", { name: "Rensa filter" }));

  expect(screen.getByText("Visar 3 av 3 leder")).toBeOnTheScreen();
  expect(screen.getByText("Åsundens strandstig")).toBeOnTheScreen();
  expect(screen.getByPlaceholderText("Sök efter led eller ort...").props.value).toBe("");
});

it("also clears from inside the sheet", async () => {
  await show();
  await search("kvarn");

  await act(() => defined(mockModal.props, "the filter modal").onClearFilters());

  expect(screen.getByText("Visar 3 av 3 leder")).toBeOnTheScreen();
});

it("keeps the filter sheet shut until it is asked for", async () => {
  await show();

  expect(screen.queryByTestId("filter-modal")).not.toBeOnTheScreen();

  await user.press(screen.getByRole("button", { name: "Filtrera" }));

  expect(screen.getByTestId("filter-modal")).toBeOnTheScreen();
});

it("shuts the sheet again when it asks to be closed", async () => {
  await show();
  await user.press(screen.getByRole("button", { name: "Filtrera" }));

  await act(() => defined(mockModal.props, "the filter modal").onClose());

  expect(screen.queryByTestId("filter-modal")).not.toBeOnTheScreen();
});

// The sheet's city and difficulty pickers are built from the list, so a city with no trail is never offered.
it("gives the sheet the places and difficulties the trails actually have", async () => {
  await show();

  expect(defined(mockModal.props, "the filter modal").cities).toEqual(["Borås", "Ulricehamn"]);
  expect(defined(mockModal.props, "the filter modal").classifications).toEqual([1, 2]);
});

it("tells the sheet there is no position to measure from without a real fix", async () => {
  await show();

  expect(defined(mockModal.props, "the filter modal").hasLocation).toBe(false);
});

it("tells the sheet it has a position once there is a real fix", async () => {
  mockLocation = { latitude: 57.72, longitude: 12.94, isFallback: false };
  await show();

  expect(defined(mockModal.props, "the filter modal").hasLocation).toBe(true);
});

it("pulls the trails again on pull-to-refresh", async () => {
  await show();
  expect(mockGetAllTrails).toHaveBeenCalledTimes(1);

  await act(async () => {
    refreshControl().props.onRefresh();
  });

  expect(mockGetAllTrails).toHaveBeenCalledTimes(2);
});

// The spinner has to be the query's, not a second piece of state that can disagree with it.
it("spins the pull-to-refresh control only while a fetch is in flight", async () => {
  await show();
  expect(refreshControl().props.refreshing).toBe(false);

  const loading = deferred<TrailShortInfoResponse[]>();
  mockGetAllTrails.mockReturnValue(loading.promise);
  await act(async () => {
    refreshControl().props.onRefresh();
  });
  // react-query notifies through a zero-delay timer, so the flag arrives a tick later.
  await waitFor(() => expect(refreshControl().props.refreshing).toBeTruthy());
  expect(refreshControl().props.refreshing).toBe(true);

  await act(async () => loading.resolve(TRAILS));
  await waitFor(() => expect(refreshControl().props.refreshing).toBeFalsy());
  expect(refreshControl().props.refreshing).toBe(false);
});

it("keeps the back-to-top button away until the list has been scrolled well down", async () => {
  await show();

  expect(screen.queryByTestId("back-to-top")).not.toBeOnTheScreen();

  await act(() => scrollTo(BACK_TO_TOP_OFFSET));
  expect(screen.queryByTestId("back-to-top")).not.toBeOnTheScreen();

  await act(() => scrollTo(BACK_TO_TOP_OFFSET + 1));
  expect(screen.getByTestId("back-to-top")).toBeOnTheScreen();
});

it("takes the button away again on the way back up", async () => {
  await show();
  await act(() => scrollTo(800));
  expect(screen.getByTestId("back-to-top")).toBeOnTheScreen();

  await act(() => scrollTo(0));

  expect(screen.queryByTestId("back-to-top")).not.toBeOnTheScreen();
});

it("scrolls the list back to the top when the button is pressed", async () => {
  const scrollToOffset = jest.spyOn(FlatList.prototype, "scrollToOffset").mockImplementation(() => {});
  await show();
  await act(() => scrollTo(800));

  await user.press(screen.getByRole("button", { name: "Tillbaka till toppen" }));

  expect(scrollToOffset).toHaveBeenCalledWith({ offset: 0, animated: true });
});

it("clears the search from the box's own close button", async () => {
  await show();
  await search("kvarn");

  await user.press(screen.getByRole("button", { name: "Rensa sökningen" }));

  expect(screen.getByPlaceholderText("Sök efter led eller ort...").props.value).toBe("");
  expect(screen.getByText("Åsundens strandstig")).toBeOnTheScreen();
});

// An empty box has nothing to clear, so the button would be a dead target.
it("shows the close button only while there is something typed", async () => {
  await show();

  expect(screen.queryByTestId("search-close-icon")).not.toBeOnTheScreen();

  await search("kvarn");

  expect(screen.getByTestId("search-close-icon")).toBeOnTheScreen();
});

it("sits on the theme's background, in both themes", async () => {
  await show();
  expect(screen.getByTestId("trails-screen")).toHaveStyle({
    flex: 1,
    backgroundColor: AppDefaultTheme.colors.background,
  });

  await screen.unmount();

  await show(TRAILS, { theme: AppDarkTheme });
  expect(screen.getByTestId("trails-screen")).toHaveStyle({ backgroundColor: AppDarkTheme.colors.background });
});

// The filter button is a solid accent block, so its label and icon take the on-colour.
it("draws the filter button on the accent colour with a readable label", async () => {
  await show();

  expect(screen.getByText("Filtrera")).toHaveStyle({ color: AppDefaultTheme.colors.onSecondary });
  expect(screen.getByTestId("icon-filter-list").props.color).toBe(AppDefaultTheme.colors.onSecondary);
});

it("marks the clear-filters link with the tertiary accent", async () => {
  await show();
  await search("kvarn");

  expect(screen.getByText("Rensa filter")).toHaveStyle({ color: AppDefaultTheme.colors.tertiary });
});

// The hiker is a dark drawing on light and a light one on dark, so the asset itself changes.
it("swaps the hiker drawing for the theme on screen", async () => {
  await show(TRAILS);
  const light = getAllByType(Image)[0]?.props.source;

  await screen.unmount();

  await show(TRAILS, { theme: AppDarkTheme });
  const dark = getAllByType(Image)[0]?.props.source;

  expect(dark).not.toEqual(light);
});

it("keeps the trails on screen when a later refetch fails", async () => {
  const { queryClient } = await show();
  await screen.findByText("Kvarnstigen");
  mockGetAllTrails.mockRejectedValue(new TypeError("Network request failed"));
  await act(async () => {
    await queryClient.refetchQueries();
  });
  // Gives an error screen every tick it would need to replace the content. keep-comment: react-query notifies on a timer
  await drainTimers();

  expect(screen.getByText("Kvarnstigen")).toBeOnTheScreen();
  expect(screen.queryByText("Försök igen")).not.toBeOnTheScreen();
});

describe("trails and walks from users", () => {
  const WALK = trailShortInfo({ identifier: "w-1", name: "Kvällsrundan", isContribution: true });

  it("lists only the curated trails by default", async () => {
    await show([...TRAILS, WALK]);

    expect(screen.queryByText("Kvällsrundan")).not.toBeOnTheScreen();
    expect(screen.getByText("Kvarnstigen")).toBeOnTheScreen();
  });

  it("switches to the walks from users", async () => {
    await show([...TRAILS, WALK]);

    await user.press(screen.getByRole("tab", { name: "Promenader" }));

    expect(await screen.findByText("Kvällsrundan")).toBeOnTheScreen();
    expect(screen.queryByText("Kvarnstigen")).not.toBeOnTheScreen();
    expect(screen.getByText("Visar 1 av 1 led")).toBeOnTheScreen();
  });

  it("opens on the walks when the home screen asked for them", async () => {
    mockGetAllTrails.mockResolvedValue([...TRAILS, WALK]);
    await renderWithProviders(<TrailsScreen />, { initialAtoms: [[trailListSourceAtom, "contributions"]] });
    await screen.findByTestId("trails-screen");

    expect(await screen.findByText("Kvällsrundan")).toBeOnTheScreen();
    expect(screen.getByTestId("trails-source-contributions").props.accessibilityState).toMatchObject({
      selected: true,
    });
  });

  it("leaves the walks out of the switch while no walk from users is published", async () => {
    await show(TRAILS);

    expect(screen.queryByTestId("trails-source-contributions")).not.toBeOnTheScreen();
    expect(screen.getByTestId("trails-source-areas")).toBeOnTheScreen();
    expect(screen.getByText("Kvarnstigen")).toBeOnTheScreen();
  });

  it("lists the trails even if walks were asked for before any exist", async () => {
    mockGetAllTrails.mockResolvedValue(TRAILS);
    await renderWithProviders(<TrailsScreen />, { initialAtoms: [[trailListSourceAtom, "contributions"]] });
    await screen.findByTestId("trails-screen");

    expect(screen.getByText("Kvarnstigen")).toBeOnTheScreen();
  });
});

describe("destinations", () => {
  const AREA = {
    identifier: "rya",
    name: "Rya åsar",
    location: "",
    municipality: "Borås",
    distanceKm: null,
    facilities: [],
    trails: [],
  };

  async function showAreas() {
    mockGetAreas.mockResolvedValue([AREA]);
    await user.press(screen.getByRole("tab", { name: "Utflyktsmål" }));
    await screen.findByTestId("area-row-rya");
  }

  it("swaps the trail list, its search and the filter button for the destinations", async () => {
    await show();

    await showAreas();

    expect(screen.queryByTestId("trail-list")).not.toBeOnTheScreen();
    expect(screen.queryByPlaceholderText("Sök efter led eller ort...")).not.toBeOnTheScreen();
    expect(screen.queryByTestId("trails-filter-button")).not.toBeOnTheScreen();
    expect(screen.getByTestId("area-search")).toBeOnTheScreen();
  });

  // keep-comment: the trail list remounts at the top, so a back-to-top button from before the switch would point nowhere
  it("drops the back-to-top button after a visit to the destinations", async () => {
    await show();
    await act(() => scrollTo(800));
    expect(screen.getByTestId("back-to-top")).toBeOnTheScreen();

    await showAreas();
    await user.press(screen.getByRole("tab", { name: "Leder" }));

    expect(screen.getByTestId("trail-list")).toBeOnTheScreen();
    expect(screen.queryByTestId("back-to-top")).not.toBeOnTheScreen();
  });

  it("opens a destination in the trails tab's own stack", async () => {
    await show();
    await showAreas();

    await user.press(screen.getByRole("button", { name: "Rya åsar Borås" }));

    expect(mockNavigate).toHaveBeenCalledWith({
      pathname: "/(tabs)/trails/area/[identifier]",
      params: { identifier: "rya" },
    });
  });

  it("opens on the destinations when the home screen asked for them", async () => {
    mockGetAllTrails.mockResolvedValue(TRAILS);
    mockGetAreas.mockResolvedValue([AREA]);
    await renderWithProviders(<TrailsScreen />, { initialAtoms: [[trailListSourceAtom, "areas"]] });
    await screen.findByTestId("area-row-rya");

    expect(screen.getByTestId("trails-source-areas").props.accessibilityState).toMatchObject({ selected: true });
  });

  // keep-comment: the destinations have their own query, so a failed trails fetch must not hide them
  it("shows the destinations while the trails are still loading or have failed", async () => {
    mockGetAllTrails.mockRejectedValue(new Error("offline"));
    mockGetAreas.mockResolvedValue([AREA]);
    await renderWithProviders(<TrailsScreen />, { initialAtoms: [[trailListSourceAtom, "areas"]] });

    expect(await screen.findByTestId("area-row-rya")).toBeOnTheScreen();
  });
});
