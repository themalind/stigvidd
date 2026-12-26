// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { snackbarAtom } from "@/atoms/snackbar-atoms";
import { Achievement } from "@/data/types";
import { deferred } from "@/test/deferred";
import { achievements, hiddenSecret, locked, unlocked } from "@/test/fixtures/achievement";
import { drainTimers } from "@/test/flush";
import { renderWithProviders } from "@/test/render";
import { act, fireEvent, screen, userEvent, waitFor, within } from "@testing-library/react-native";
import AllBadgesScreen from "../all-badges-screen";

const user = userEvent.setup();

const mockGetAchievements = jest.fn();
const mockSetShowSecret = jest.fn();
jest.mock("@/api/achievements", () => ({
  getAchievementSettings: () => Promise.resolve({ enabled: true, showSecret: false }),
  getAchievements: (...args: unknown[]) => mockGetAchievements(...args),
  setShowSecretBadges: (...args: unknown[]) => mockSetShowSecret(...args),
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

it("says so when every level of a ladder is done", async () => {
  await show(unlocked("distance.longest.1", "distance-longest"));

  expect(screen.getByText("Alla nivåer klara!")).toBeOnTheScreen();
  expect(screen.queryByTestId("badge-ladder-distanceLongest-more")).not.toBeOnTheScreen();
});

it("shows a hidden secret badge as a question mark with a hint, and an unlocked one by name", async () => {
  await show(
    { ...unlocked("time.morning.1", "time-morning"), secret: true },
    hiddenSecret("time.evening.1", "time-evening"),
  );

  const secret = within(screen.getByTestId("badges-secret"));
  expect(secret.getByText("Morgon\u00adpiggen")).toBeOnTheScreen();
  expect(secret.getByText("Hemligt märke")).toBeOnTheScreen();
  expect(secret.getByText("När solen går ner…")).toBeOnTheScreen();
  expect(secret.queryByText("Kvälls\u00advandraren")).not.toBeOnTheScreen();
  expect(secret.getByText("1 av 2 hittade")).toBeOnTheScreen();
});

it("saves the choice to show secrets, and then tells what they take", async () => {
  await show(hiddenSecret("time.evening.10", "time-evening"));
  mockSetShowSecret.mockResolvedValue({ enabled: true, showSecret: true });
  mockGetAchievements.mockResolvedValue(
    achievements({ achievements: [{ ...locked("time.evening.10", "time-evening", 3, 10), secret: true }] }),
  );

  await fireEvent(screen.getByTestId("show-secret-switch"), "valueChange", true);

  expect(await screen.findByText("Kvälls\u00advandraren 10")).toBeOnTheScreen();
  expect(screen.getByText("Starta 10 turer mellan klockan 20 och midnatt.")).toBeOnTheScreen();
  expect(screen.getByText("3 av 10")).toBeOnTheScreen();
  expect(mockSetShowSecret).toHaveBeenCalledWith(true);
  expect(screen.getByTestId("show-secret-switch")).toHaveProp("value", true);
});

it("goes back to the profile, once in focus, when achievements turn out to be off", async () => {
  await show(hiddenSecret("time.evening.1", "time-evening"));
  mockFocus();
  mockSetShowSecret.mockResolvedValue({ enabled: false, showSecret: true });

  await fireEvent(screen.getByTestId("show-secret-switch"), "valueChange", true);
  await waitFor(() => expect(screen.queryByTestId("all-badges-screen")).not.toBeOnTheScreen());
  expect(mockDismissTo).not.toHaveBeenCalled();

  mockFocus();
  expect(mockDismissTo).toHaveBeenCalledWith("/(tabs)/(profile-stack)/profile-page");
});

it("shows the choice while it is saved, and takes it back and says so when it cannot be", async () => {
  const { store } = await show(hiddenSecret("time.evening.1", "time-evening"));
  const saving = deferred();
  mockSetShowSecret.mockReturnValue(saving.promise);

  await fireEvent(screen.getByTestId("show-secret-switch"), "valueChange", true);
  await waitFor(() => expect(screen.getByTestId("show-secret-switch")).toHaveProp("value", true));
  await act(() => saving.reject(new Error("nere")));

  await waitFor(() =>
    expect(store.get(snackbarAtom)).toMatchObject({ message: "Det gick inte att spara. Försök igen." }),
  );
  await waitFor(() => expect(screen.getByTestId("show-secret-switch")).toHaveProp("value", false));
  expect(screen.getByText("Hemligt märke")).toBeOnTheScreen();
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

it("reads a secret badge to a screen reader as one row", async () => {
  await show(hiddenSecret("time.evening.1", "time-evening"));

  expect(screen.getByLabelText("Hemligt märke. När solen går ner…")).toBeOnTheScreen();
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
