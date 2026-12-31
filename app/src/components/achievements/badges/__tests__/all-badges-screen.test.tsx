// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { BADGE_ICONS } from "@/constants/badge-icons";
import { AppDefaultTheme } from "@/constants/theme";
import { Achievement, Season } from "@/data/types";
import { trackAppState } from "@/test/app-state";
import { getAllByType } from "@/test/composites";
import { achievement, achievements, hiddenSecret, locked, unlocked } from "@/test/fixtures/achievement";
import { drainTimers } from "@/test/flush";
import { renderWithProviders } from "@/test/render";
import { act, screen, userEvent, waitFor, within } from "@testing-library/react-native";
import { Path } from "react-native-svg";
import AllBadgesScreen from "../all-badges-screen";

const user = userEvent.setup();

let mockEnabled = true;
const mockGetAchievements = jest.fn();
jest.mock("@/api/achievements", () => ({
  getAchievementSettings: () => Promise.resolve({ enabled: mockEnabled }),
  getAchievements: (...args: unknown[]) => mockGetAchievements(...args),
}));

jest.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ isAuthenticated: true }),
}));

jest.mock("@/components/layout/back-button", () => () => null);

const mockDismissTo = jest.fn();
let mockFocus: () => void;
jest.mock("expo-router", () => ({
  useFocusEffect: (callback: () => void) => {
    mockFocus = callback;
  },
  router: { dismissTo: (...args: unknown[]) => mockDismissTo(...args) },
}));

beforeEach(() => {
  mockEnabled = true;
});

const TOTAL = [
  unlocked("distance.total.1", "distance-total"),
  unlocked("distance.total.5", "distance-total"),
  locked("distance.total.10", "distance-total", 6.4, 10),
  locked("distance.total.25", "distance-total", 6.4, 25),
  locked("distance.total.50", "distance-total", 6.4, 50),
];

async function show(...badges: Achievement[]) {
  mockGetAchievements.mockResolvedValue(achievements({ achievements: badges }));
  const rendered = await renderWithProviders(<AllBadgesScreen />);
  await screen.findByTestId("all-badges-screen");
  return rendered;
}

it("shows the unlocked and the locked badges apart, the locked with their progress", async () => {
  await show(unlocked("seasons.all", "seasons-all"), locked("distance.journey", "distance-journey", 7, 2863));

  expect(
    within(screen.getByTestId("badges-unlocked")).getByRole("button", { name: "Årstidsvandraren, klart" }),
  ).toBeOnTheScreen();
  expect(
    within(screen.getByTestId("badges-upcoming")).getByRole("button", { name: "Den långa resan, 7 av 2863\u00a0km" }),
  ).toBeOnTheScreen();
  expect(screen.getByText("1 av 2 klara")).toBeOnTheScreen();
});

it("tells what a badge takes, and when it was unlocked, when it is pressed", async () => {
  await show(unlocked("seasons.all", "seasons-all", "2026-12-05T10:00:00Z"));

  await user.press(screen.getByTestId("badge-seasons.all"));

  const dialog = within(screen.getByTestId("badge-dialog"));
  expect(dialog.getByText(/^Gå en tur på vintern, våren, sommaren och hösten/)).toBeOnTheScreen();
  expect(dialog.getByText("Klart 5 december 2026")).toBeOnTheScreen();
  expect(dialog.getByRole("image", { name: "Årstidsvandraren, klart" })).toBeOnTheScreen();

  await user.press(dialog.getByTestId("badge-dialog-ok"));
  await waitFor(() => expect(screen.queryByTestId("badge-dialog")).not.toBeOnTheScreen());
});

describe("the badge for all four seasons", () => {
  function seasonsBadge(seasons?: Season[]) {
    return achievement({ key: "seasons.all", iconKey: "seasons-all", progress: { current: 2, target: 4, seasons } });
  }

  async function open(badge: Achievement) {
    await show(badge);
    await user.press(screen.getByTestId("badge-seasons.all"));
    return within(screen.getByTestId("badge-dialog"));
  }

  it("tells which seasons are walked and which are left", async () => {
    const dialog = await open(seasonsBadge(["Winter", "Summer"]));

    for (const name of ["Vinter, klar", "Vår, kvar", "Sommar, klar", "Höst, kvar"]) {
      expect(dialog.getByLabelText(name)).toBeOnTheScreen();
    }
    expect(dialog.getAllByTestId("icon-check", { includeHiddenElements: true })).toHaveLength(2);
    expect(dialog.getAllByTestId("icon-blank", { includeHiddenElements: true })).toHaveLength(2);
    expect(dialog.getByText("Vinter")).toHaveStyle({ color: AppDefaultTheme.colors.onSurface });
    expect(dialog.getByText("Vår")).toHaveStyle({ color: AppDefaultTheme.colors.onSurfaceVariant, opacity: 0.8 });
    expect(dialog.getByText("2 av 4")).toBeOnTheScreen();
  });

  it("has every season walked once it is unlocked", async () => {
    const dialog = await open(unlocked("seasons.all", "seasons-all"));

    expect(dialog.getAllByLabelText(/, klar$/)).toHaveLength(4);
  });

  it("leaves no room for a tick while no season is walked", async () => {
    const dialog = await open(seasonsBadge([]));

    expect(dialog.getAllByLabelText(/, kvar$/)).toHaveLength(4);
    expect(dialog.queryByTestId("icon-blank", { includeHiddenElements: true })).not.toBeOnTheScreen();
  });

  it("shows only the count while the server does not say which", async () => {
    const dialog = await open(seasonsBadge());

    expect(dialog.queryByTestId("badge-steps")).not.toBeOnTheScreen();
    expect(dialog.getByText("2 av 4")).toBeOnTheScreen();
  });
});

it("shows no steps for a badge without any", async () => {
  await show(unlocked("distance.journey", "distance-journey"));

  await user.press(screen.getByTestId("badge-distance.journey"));

  expect(within(screen.getByTestId("badge-dialog")).queryByTestId("badge-steps")).not.toBeOnTheScreen();
});

it("gives no date for a badge from earlier walks", async () => {
  await show({ ...unlocked("seasons.all", "seasons-all"), backdated: true });

  await user.press(screen.getByTestId("badge-seasons.all"));

  const dialog = within(screen.getByTestId("badge-dialog"));
  expect(dialog.getByText("Räknat från dina tidigare turer.")).toBeOnTheScreen();
  expect(dialog.queryByText(/^Klart/)).not.toBeOnTheScreen();
});

it("lets Android break a long badge name at its soft hyphen", async () => {
  await show(unlocked("seasons.all", "seasons-all"));

  expect(screen.getByText("Årstids\u00advandraren")).toHaveProp("android_hyphenationFrequency", "normal");
});

it("shows a ladder's unlocked levels and the next one, and the rest on request", async () => {
  await show(...TOTAL);
  const ladder = within(screen.getByTestId("badge-ladder-distanceTotal"));

  expect(ladder.getByLabelText("Klara nivåer: 1, 5")).toBeOnTheScreen();
  expect(ladder.getByText("Gå 10 km sammanlagt.")).toBeOnTheScreen();
  expect(ladder.getByText("6,4 av 10 km")).toBeOnTheScreen();
  expect(ladder.queryByText("25")).not.toBeOnTheScreen();

  await user.press(ladder.getByRole("button", { name: "Visa 2 nivåer till" }));
  expect(ladder.getByText("25")).toBeOnTheScreen();
  expect(ladder.getByText("50")).toBeOnTheScreen();

  await user.press(ladder.getByRole("button", { name: "Visa färre" }));
  expect(ladder.queryByText("25")).not.toBeOnTheScreen();
});

it.each([
  { key: "hikes.count", iconKey: "hikes-count", ladder: "hikesCount", title: "Antal turer" },
  { key: "weeks", iconKey: "weeks", ladder: "weeks", title: "Veckovandraren" },
])("shows the levels of $key together, not as badges of their own", async ({ key, iconKey, ladder, title }) => {
  await show(unlocked(`${key}.4`, iconKey), locked(`${key}.10`, iconKey, 7, 10), locked(`${key}.26`, iconKey, 7, 26));

  const card = within(screen.getByTestId(`badge-ladder-${ladder}`));
  expect(card.getByText(title)).toBeOnTheScreen();
  expect(card.getByLabelText("Klara nivåer: 4")).toBeOnTheScreen();
  expect(card.getByText("7 av 10")).toBeOnTheScreen();
  expect(card.getByRole("button", { name: "Visa 1 nivå till" })).toBeOnTheScreen();
  expect(screen.queryByTestId("badges-unlocked")).not.toBeOnTheScreen();
  expect(screen.queryByTestId("badges-upcoming")).not.toBeOnTheScreen();
});

describe("the weeks ladder", () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date(2026, 11, 31, 12) });
  });

  async function showWeeks(latestWeek?: string | null) {
    await show(achievement({ key: "weeks.4", iconKey: "weeks", progress: { current: 2, target: 4, latestWeek } }));
    return within(screen.getByTestId("badge-ladder-weeks"));
  }

  it("ticks this week once it is counted", async () => {
    const card = await showWeeks("2026-12-28");

    expect(card.getByLabelText("Den här veckan, klar")).toBeOnTheScreen();
    expect(card.getByTestId("icon-check", { includeHiddenElements: true })).toBeOnTheScreen();
  });

  it("leaves this week open until a walk counts", async () => {
    const card = await showWeeks("2026-12-21");

    expect(card.getByLabelText("Den här veckan: ingen tur än")).toBeOnTheScreen();
    expect(card.queryByTestId("icon-check", { includeHiddenElements: true })).not.toBeOnTheScreen();
  });

  it("leaves the new week open when the app comes back into view after Sunday", async () => {
    const comeBack = trackAppState();
    const card = await showWeeks("2026-12-28");

    jest.setSystemTime(new Date(2027, 0, 4, 8));
    await comeBack();

    expect(card.getByLabelText("Den här veckan: ingen tur än")).toBeOnTheScreen();
  });

  it("says nothing about this week while the server does not", async () => {
    const card = await showWeeks();

    expect(card.queryByTestId("badge-steps")).not.toBeOnTheScreen();
  });
});

it("fills the levels done with colour and greys out the next", async () => {
  await show(...TOTAL);

  const { primary, surfaceVariant } = AppDefaultTheme.colors;
  expect(screen.getByTestId("badge-level-distance.total.5", { includeHiddenElements: true })).toHaveStyle({
    backgroundColor: primary,
  });
  expect(screen.getByTestId("badge-level-distance.total.10")).toHaveStyle({ backgroundColor: surfaceVariant });
});

it("says so when every level of a ladder is done", async () => {
  await show(unlocked("distance.longest.1", "distance-longest"));

  expect(screen.getByText("Alla nivåer klara!")).toBeOnTheScreen();
  expect(screen.queryByTestId("badge-ladder-distanceLongest-more")).not.toBeOnTheScreen();
});

it("shows a hidden secret badge only as a question mark, and an unlocked one by name", async () => {
  await show(
    { ...unlocked("time.morning.1", "time-morning"), secret: true },
    hiddenSecret("time.evening.1", "time-evening"),
  );

  const secret = within(screen.getByTestId("badges-secret"));
  expect(secret.getByText("Morgon\u00adpiggen")).toBeOnTheScreen();
  expect(secret.getByRole("button", { name: "Hemligt märke" })).toBeOnTheScreen();
  expect(secret.queryByText("Hemligt märke")).not.toBeOnTheScreen();
  expect(secret.queryByText("När solen går ner…")).not.toBeOnTheScreen();
  expect(secret.getByText("1 av 2 hittade")).toBeOnTheScreen();
});

it("gives only the hint when a hidden secret badge is pressed", async () => {
  await show(hiddenSecret("time.evening.1", "time-evening"));

  await user.press(screen.getByRole("button", { name: "Hemligt märke" }));

  const dialog = within(screen.getByTestId("badge-dialog"));
  expect(dialog.getByText("Hemligt märke")).toBeOnTheScreen();
  expect(dialog.getByText("När solen går ner…")).toBeOnTheScreen();
  expect(dialog.queryByText(/Kvälls|klockan 20/)).not.toBeOnTheScreen();
  expect(dialog.queryByTestId("badge-progress-time.evening.1")).not.toBeOnTheScreen();
  const questionMark = BADGE_ICONS["state-secret"].icon.stroke;
  expect(getAllByType(Path).map((path) => path.props.d)).toEqual([questionMark, questionMark]);
});

it("goes back to the profile, once in focus, when achievements turn out to be off", async () => {
  const { queryClient } = await show(unlocked("seasons.all", "seasons-all"));
  mockFocus();

  mockEnabled = false;
  await act(() => queryClient.refetchQueries({ queryKey: ["achievements", "settings"] }));
  await drainTimers();
  expect(mockDismissTo).not.toHaveBeenCalled();

  mockFocus();
  expect(mockDismissTo).toHaveBeenCalledWith("/(tabs)/(profile-stack)/profile-page");
});

it("hides a badge this version does not know, and asks for an update", async () => {
  await show(unlocked("seasons.all", "seasons-all"), unlocked("adventure.picky", "adventure-picky"));

  expect(screen.getByText("Uppdatera appen för att se nya märken")).toBeOnTheScreen();
  expect(screen.queryByTestId("badge-adventure.picky")).not.toBeOnTheScreen();
  expect(screen.getByText("1 av 1 klara")).toBeOnTheScreen();
});

it("asks for no update when every badge is known", async () => {
  await show(unlocked("seasons.all", "seasons-all"));

  expect(screen.queryByTestId("badges-update-app")).not.toBeOnTheScreen();
});

it("shows a new user the first levels to walk towards, and nothing as done", async () => {
  await show(locked("distance.total.1", "distance-total", 0, 1), locked("hikes.count.1", "hikes-count", 0, 1));

  expect(screen.getByText("0 av 2 klara")).toBeOnTheScreen();
  expect(screen.queryByTestId("badges-unlocked")).not.toBeOnTheScreen();
  expect(screen.queryByLabelText(/^Klara nivåer/)).not.toBeOnTheScreen();
  expect(screen.getByText("0 av 1 km")).toBeOnTheScreen();
  expect(screen.getByText("0 av 1")).toBeOnTheScreen();
});

it("keeps the badges it has when a later fetch fails", async () => {
  const { queryClient } = await show(unlocked("seasons.all", "seasons-all"));
  mockGetAchievements.mockRejectedValue(new Error("nere"));

  await act(() => queryClient.refetchQueries({ queryKey: ["achievements", "badges"] }));
  await drainTimers();

  expect(queryClient.getQueryState(["achievements", "badges"])?.status).toBe("error");
  expect(screen.getByTestId("badge-seasons.all")).toBeOnTheScreen();
});

it("shows an error when the badges cannot be read, and the badges after a retry", async () => {
  mockGetAchievements.mockRejectedValue(new Error("nere"));
  await renderWithProviders(<AllBadgesScreen />);
  const retry = await screen.findByText("Försök igen");

  mockGetAchievements.mockResolvedValue(achievements({ achievements: [unlocked("seasons.all", "seasons-all")] }));
  await user.press(retry);

  expect(await screen.findByTestId("badge-seasons.all")).toBeOnTheScreen();
});
