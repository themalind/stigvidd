// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { snackbarAtom } from "@/atoms/snackbar-atoms";
import { Achievement, AchievementSettings } from "@/data/types";
import { track } from "@/services/analytics";
import { deferred } from "@/test/deferred";
import { areaBadge, locked, titled } from "@/test/fixtures/achievement";
import { drainTimers } from "@/test/flush";
import { renderWithProviders } from "@/test/render";
import { fireEvent, screen, userEvent, waitFor } from "@testing-library/react-native";
import TitleButton from "../title-button";

const user = userEvent.setup();

const mockGetSettings = jest.fn();
const mockChoose = jest.fn();
const mockShow = jest.fn();
jest.mock("@/api/achievements", () => ({
  getAchievementSettings: () => mockGetSettings(),
  chooseAchievementTitle: (...args: unknown[]) => mockChoose(...args),
  showTitleToFriends: (...args: unknown[]) => mockShow(...args),
}));

const mockTrack = jest.mocked(track);
jest.mock("@/services/analytics");

const KM = titled("distance.total.1", "distance-total");
const NIGHT = titled("time.night", "time-night");
const AREA = { ...areaBadge(7, "Rya åsar", { Ryaleden: true }, "2026-12-05T10:00:00Z"), titleKey: "area.complete.7" };

async function show(selectedTitleKey: string | null, badges: Achievement[], showTitleToFriends = false) {
  mockGetSettings.mockResolvedValue({ enabled: true, selectedTitleKey, showTitleToFriends });
  return renderWithProviders(<TitleButton achievements={badges} />);
}

async function open() {
  await user.press(await screen.findByTestId("title-button"));
}

it("shows the chosen title, and says that it can be changed", async () => {
  await show("time.night", [KM, NIGHT]);

  expect(await screen.findByText("Nattugglan")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Din titel: Nattugglan. Byt titel" })).toBeOnTheScreen();
});

it("names the title of an area after the area", async () => {
  await show("area.complete.7", [AREA]);

  expect(await screen.findByText("Hemma på Rya åsar")).toBeOnTheScreen();
});

it.each([
  ["no title is chosen", null],
  ["the chosen title's area is gone", "area.complete.99"],
])("asks for a choice when %s", async (_case, selected) => {
  await show(selected, [KM]);

  expect(await screen.findByText("Välj titel")).toBeOnTheScreen();
});

it("is not there until a badge that gives a title is unlocked", async () => {
  await show(null, [{ ...locked("weeks.4", "weeks", 1, 4), titleKey: "weeks.4" }]);
  await drainTimers();

  expect(screen.queryByTestId("title-button")).not.toBeOnTheScreen();
});

it("lists the unlocked titles under their headings, with what they took and the current one marked", async () => {
  await show("time.night", [KM, NIGHT, AREA, { ...locked("weeks.4", "weeks", 1, 4), titleKey: "weeks.4" }]);
  await open();

  expect(screen.getAllByRole("radio").map((option) => String(option.props.testID))).toEqual([
    "title-option-time.night",
    "title-option-area.complete.7",
    "title-option-distance.total.1",
    "title-option-none",
  ]);
  for (const text of ["Hur du går", "Platser", "Nivå", "Starta en tur mellan midnatt och klockan 4."]) {
    expect(screen.getByText(text)).toBeOnTheScreen();
  }
  expect(screen.getByRole("radio", { checked: true })).toHaveTextContent(/Nattugglan/);
});

it("lists a title that several badges give once, with what the first of them took", async () => {
  await show(null, [
    titled("oneshot.easy.extreme", "oneshot", "oneshot.extreme"),
    titled("oneshot.hard.extreme", "oneshot", "oneshot.extreme"),
  ]);
  await open();

  expect(screen.getAllByText("Den uthålliga")).toHaveLength(1);
  expect(screen.getByTestId("title-option-oneshot.extreme")).toHaveTextContent(/lätt/i);
});

it.each([
  ["another title", "title-option-distance.total.1", "distance.total.1", "Nybörjaren"],
  ["no title", "title-option-none", null, "Välj titel"],
])("saves %s, and shows it", async (_case, option, titleKey, shown) => {
  mockChoose.mockResolvedValue({ enabled: true, selectedTitleKey: titleKey });
  await show("time.night", [KM, NIGHT]);
  await open();

  await user.press(screen.getByTestId(option));
  await user.press(screen.getByTestId("title-dialog-save"));

  await waitFor(() => expect(screen.getByTestId("title-button")).toHaveTextContent(shown));
  expect(mockChoose).toHaveBeenCalledWith(titleKey);
  expect(screen.queryByTestId("title-dialog")).not.toBeOnTheScreen();
  expect(mockTrack).toHaveBeenCalledWith("achievements.title_chosen", {});
});

it.each([
  ["on", false, true],
  ["off", true, false],
])(
  "turns showing the title to friends %s, and sends no title, which can be newer on another phone",
  async (_case, before, after) => {
    mockShow.mockResolvedValue({ enabled: true, selectedTitleKey: "time.night", showTitleToFriends: after });
    await show("time.night", [KM, NIGHT], before);
    await open();
    expect(screen.getByRole("switch", { name: "Visa min titel för vänner" })).toHaveProp("value", before);

    await fireEvent(screen.getByTestId("title-show-to-friends"), "valueChange", after);
    await user.press(screen.getByTestId("title-dialog-save"));

    await waitFor(() => expect(mockShow).toHaveBeenCalledWith(after));
    expect(mockChoose).not.toHaveBeenCalled();
    await open();
    expect(screen.getByTestId("title-show-to-friends")).toHaveProp("value", after);
  },
);

it("saves who sees the title before the title itself when both are changed", async () => {
  const visibility = deferred<AchievementSettings>();
  mockShow.mockReturnValue(visibility.promise);
  mockChoose.mockResolvedValue({ enabled: true, selectedTitleKey: "distance.total.1", showTitleToFriends: false });
  await show("time.night", [KM, NIGHT], true);
  await open();
  await user.press(screen.getByTestId("title-option-distance.total.1"));
  await fireEvent(screen.getByTestId("title-show-to-friends"), "valueChange", false);
  await user.press(screen.getByTestId("title-dialog-save"));

  await waitFor(() => expect(mockShow).toHaveBeenCalledWith(false));
  expect(mockChoose).not.toHaveBeenCalled();
  visibility.resolve({ enabled: true, selectedTitleKey: "time.night", showTitleToFriends: false });

  await waitFor(() => expect(mockChoose).toHaveBeenCalledWith("distance.total.1"));
});

it("keeps the saved choice when a read from before it answers last", async () => {
  const { queryClient } = await show("time.night", [NIGHT]);
  await open();
  const oldRead = deferred<AchievementSettings>();
  mockGetSettings.mockReturnValueOnce(oldRead.promise);
  void queryClient.invalidateQueries({ queryKey: ["achievements", "settings"] });
  const saved = { enabled: true, selectedTitleKey: "time.night", showTitleToFriends: true };
  mockGetSettings.mockResolvedValue(saved);
  mockShow.mockResolvedValue(saved);

  await fireEvent(screen.getByTestId("title-show-to-friends"), "valueChange", true);
  await user.press(screen.getByTestId("title-dialog-save"));
  await waitFor(() => expect(mockShow).toHaveBeenCalled());
  oldRead.resolve({ ...saved, showTitleToFriends: false });
  await drainTimers();

  await open();
  expect(screen.getByTestId("title-show-to-friends")).toHaveProp("value", true);
});

it("shows the switch as it was set while that is being saved, also after a title was picked", async () => {
  mockShow.mockReturnValue(deferred<AchievementSettings>().promise);
  await show("time.night", [KM, NIGHT]);
  await open();
  await fireEvent(screen.getByTestId("title-show-to-friends"), "valueChange", true);
  await user.press(screen.getByTestId("title-dialog-save"));
  await open();
  await user.press(screen.getByTestId("title-option-distance.total.1"));
  await user.press(screen.getByTestId("title-dialog-save"));

  await open();

  expect(screen.getByTestId("title-show-to-friends")).toHaveProp("value", true);
});

it("changes nothing when the choice is cancelled, and starts from the current title the next time", async () => {
  await show("time.night", [KM, NIGHT]);
  await open();

  await user.press(screen.getByTestId("title-option-distance.total.1"));
  await fireEvent(screen.getByTestId("title-show-to-friends"), "valueChange", true);
  await user.press(screen.getByTestId("title-dialog-cancel"));
  await open();

  expect(mockChoose).not.toHaveBeenCalled();
  expect(mockShow).not.toHaveBeenCalled();
  expect(screen.getByRole("radio", { checked: true })).toHaveTextContent(/Nattugglan/);
});

it("marks nothing for a title the app does not know, and keeps it when nothing else is chosen", async () => {
  await show("moon.walk", [KM]);
  await open();

  expect(screen.queryByRole("radio", { checked: true })).not.toBeOnTheScreen();
  await user.press(screen.getByTestId("title-dialog-save"));

  expect(screen.queryByTestId("title-dialog")).not.toBeOnTheScreen();
  expect(mockChoose).not.toHaveBeenCalled();
});

it("lets the user change back while the first choice is being saved", async () => {
  const first = deferred<AchievementSettings>();
  mockChoose.mockReturnValueOnce(first.promise);
  mockChoose.mockResolvedValue({ enabled: true, selectedTitleKey: "time.night" });
  await show("time.night", [KM, NIGHT]);
  await open();
  await user.press(screen.getByTestId("title-option-distance.total.1"));
  await user.press(screen.getByTestId("title-dialog-save"));
  expect(await screen.findByText("Nybörjaren")).toBeOnTheScreen();

  await open();
  await user.press(screen.getByTestId("title-option-time.night"));
  await user.press(screen.getByTestId("title-dialog-save"));
  expect(mockChoose).toHaveBeenCalledTimes(1);
  first.resolve({ enabled: true, selectedTitleKey: "distance.total.1" });

  await waitFor(() => expect(mockChoose.mock.calls).toEqual([["distance.total.1"], ["time.night"]]));
  expect(await screen.findByText("Nattugglan")).toBeOnTheScreen();
});

it("saves the title it already shows when picked, since another page can be saving another one", async () => {
  mockChoose.mockResolvedValue({ enabled: true, selectedTitleKey: "time.night" });
  await show("time.night", [KM, NIGHT]);
  await open();

  await user.press(screen.getByTestId("title-option-time.night"));
  await user.press(screen.getByTestId("title-dialog-save"));

  await waitFor(() => expect(mockChoose).toHaveBeenCalledWith("time.night"));
});

it("keeps a title that arrived while the dialog was open when nothing was picked", async () => {
  const { queryClient } = await show(null, [KM]);
  await open();
  queryClient.setQueryData(["achievements", "settings"], { enabled: true, selectedTitleKey: "distance.total.1" });

  await waitFor(() => expect(screen.getByRole("radio", { checked: true })).toHaveTextContent(/Nybörjaren/));
  await user.press(screen.getByTestId("title-dialog-save"));

  expect(mockChoose).not.toHaveBeenCalled();
});

it("reads the settings again when the choice cannot be saved, since the title can be gone", async () => {
  mockChoose.mockRejectedValue(new Error("404"));
  await show("time.night", [KM, NIGHT]);
  await open();
  mockGetSettings.mockResolvedValue({ enabled: true, selectedTitleKey: null });

  await user.press(screen.getByTestId("title-option-distance.total.1"));
  await user.press(screen.getByTestId("title-dialog-save"));

  expect(await screen.findByText("Välj titel")).toBeOnTheScreen();
});

it("says so, and shows that friends still see the title, when hiding it cannot be saved", async () => {
  mockShow.mockRejectedValue(new Error("nere"));
  const { store } = await show("time.night", [NIGHT], true);
  await open();
  await fireEvent(screen.getByTestId("title-show-to-friends"), "valueChange", false);
  await user.press(screen.getByTestId("title-dialog-save"));

  await waitFor(() =>
    expect(store.get(snackbarAtom)).toMatchObject({ type: "error", message: "Det gick inte att spara. Försök igen." }),
  );
  await open();
  expect(screen.getByTestId("title-show-to-friends")).toHaveProp("value", true);
});

it("keeps the old title and says so when the choice cannot be saved", async () => {
  const answer = deferred();
  mockChoose.mockReturnValue(answer.promise);
  const { store } = await show("time.night", [KM, NIGHT]);
  await open();
  await user.press(screen.getByTestId("title-option-none"));
  await user.press(screen.getByTestId("title-dialog-save"));

  answer.reject(new Error("nere"));

  await waitFor(() =>
    expect(store.get(snackbarAtom)).toMatchObject({ type: "error", message: "Det gick inte att spara. Försök igen." }),
  );
  expect(screen.getByText("Nattugglan")).toBeOnTheScreen();
  expect(mockTrack).not.toHaveBeenCalled();
});
