// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { AppDefaultTheme } from "@/constants/theme";
import { Achievement } from "@/data/types";
import { track } from "@/services/analytics";
import { openRouteBeneath } from "@/services/open-route-beneath";
import {
  achievement,
  achievements,
  boxBadge,
  milestone,
  SERVER_CATALOG,
  titled,
  unlocked,
} from "@/test/fixtures/achievement";
import { drainTimers } from "@/test/flush";
import { stubMeasureInWindow } from "@/test/measure";
import { renderWithProviders } from "@/test/render";
import { focusManager } from "@tanstack/react-query";
import { act, fireEvent, screen, userEvent, waitFor, within } from "@testing-library/react-native";
import { processColor } from "react-native";
import BadgeCelebration from "../badge-celebration";

const user = userEvent.setup();

const mockGetUnseen = jest.fn();
const mockMarkSeen = jest.fn();
const mockChooseTitle = jest.fn();
let mockEnabled: boolean;
let mockSelectedTitle: string | null;
// keep-comment: badges the user had before the ones to celebrate
let mockEarlier: Achievement[];
jest.mock("@/api/achievements", () => ({
  getAchievementSettings: () => Promise.resolve({ enabled: mockEnabled, selectedTitleKey: mockSelectedTitle }),
  chooseAchievementTitle: (...args: unknown[]) => mockChooseTitle(...args),
  getAchievements: () => Promise.resolve(mockCatalog()),
  getUnseenAchievements: () => mockGetUnseen(),
  markAchievementsSeen: (...args: unknown[]) => mockMarkSeen(...args),
}));

jest.mock("@/atoms/user-atoms", () => {
  const { atom } = jest.requireActual("jotai");
  return { stigviddUserAtom: atom({ data: { nickName: "stigfinnaren" } }) };
});

jest.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ isAuthenticated: true }),
}));

let mockHikeInProgress: { status: string } | null;
jest.mock("@/hooks/hike/useHikeInProgress", () => ({
  useHikeInProgress: () => mockHikeInProgress,
}));

jest.mock("@/hooks/useRouteNavigation", () => ({ useRouteNavigation: () => "navigation" }));

const mockOpenRoute = jest.mocked(openRouteBeneath);
jest.mock("@/services/open-route-beneath", () => ({ openRouteBeneath: jest.fn() }));

const mockTrack = jest.mocked(track);
jest.mock("@/services/analytics");

let mockReduceMotion: boolean;
jest.mock("react-native-reanimated", () => ({
  ...jest.requireActual("react-native-reanimated/mock"),
  useReducedMotion: () => mockReduceMotion,
}));

function mockCatalog() {
  return achievements({
    achievements: Object.entries(SERVER_CATALOG).flatMap(([iconKey, keys]) =>
      keys.map(
        (key) =>
          mockEarlier.find((badge) => badge.key === key) ??
          (iconKey === "distance-total" ? milestone(Number(key.split(".").at(-1))) : achievement({ key, iconKey })),
      ),
    ),
  });
}

const longest = (km: number) => unlocked(`distance.longest.${km}`, "distance-longest");
const HIKES = unlocked("hikes.count.1", "hikes-count");
const WEEKS = unlocked("weeks.4", "weeks");
const NIGHT = titled("time.night", "time-night");
const TRAIL = titled("trails.distinct.1", "trails-distinct");

async function show(...unseen: Achievement[]) {
  mockGetUnseen.mockResolvedValue(achievements({ achievements: unseen }));
  const rendered = await renderWithProviders(<BadgeCelebration />);
  await waitFor(() => (mockEnabled ? expect(mockGetUnseen).toHaveBeenCalled() : undefined));
  return rendered;
}

// keep-comment: the confetti waits for the place of the title's icon, which Jest never lays out
async function untilShown() {
  await screen.findByTestId("badge-celebration");
  await fireEvent(screen.getByTestId("badge-celebration-icon"), "layout");
}

async function pressDone() {
  await untilShown();
  await user.press(screen.getByRole("button", { name: "Klar" }));
}

function confetti(size: "small" | "big") {
  return screen.queryByTestId(`confetti-${size}`, { includeHiddenElements: true });
}

beforeEach(async () => {
  await stubMeasureInWindow();
  mockEnabled = true;
  mockSelectedTitle = null;
  mockEarlier = [];
  mockHikeInProgress = null;
  mockReduceMotion = false;
  mockMarkSeen.mockResolvedValue(undefined);
  mockOpenRoute.mockResolvedValue(undefined);
});

it("celebrates one new badge with its picture, what it took, what comes next and confetti", async () => {
  await show(WEEKS);

  await untilShown();
  expect(screen.getByText("Nytt märke!")).toBeOnTheScreen();
  expect(within(screen.getByTestId("celebration-picture")).getByRole("image")).toBeOnTheScreen();
  expect(screen.getByText("Vecko\u00advandraren 4")).toBeOnTheScreen();
  expect(screen.getByText("Gå en tur under 4 olika veckor. De behöver inte komma i rad.")).toBeOnTheScreen();
  expect(screen.getByText("Nästa: Vecko\u00advandraren 10")).toBeOnTheScreen();
  expect(confetti("small")).toBeOnTheScreen();
});

it("changes the old level for the new one, and calls it a new level", async () => {
  await show(unlocked("weeks.10", "weeks"));

  await untilShown();
  expect(screen.getByText("Ny nivå!")).toBeOnTheScreen();
  expect(screen.getByTestId("celebration-name")).toHaveTextContent("Vecko\u00advandraren 4");
  expect(confetti("small")).not.toBeOnTheScreen();

  await waitFor(() => expect(screen.getByTestId("celebration-name")).toHaveTextContent("Vecko\u00advandraren 10"));
  expect(confetti("small")).toBeOnTheScreen();
});

it("counts through several levels of one walk, with the big confetti last", async () => {
  await show(longest(1), longest(2), longest(3));

  await untilShown();
  expect(screen.getByText("3 nivåer på en tur!")).toBeOnTheScreen();
  expect(screen.getByTestId("celebration-name")).toHaveTextContent("Längsta 1 km");
  expect(confetti("big")).not.toBeOnTheScreen();

  await waitFor(() => expect(screen.getByTestId("celebration-name")).toHaveTextContent("Längsta 3 km"), {
    timeout: 3000,
  });
  expect(confetti("big")).toBeOnTheScreen();
  expect(screen.getByText("Nästa: Längsta 5 km")).toBeOnTheScreen();
});

it("shows the last level at once and no confetti when the phone asks for less motion", async () => {
  mockReduceMotion = true;
  await show(longest(1), longest(2), longest(3));

  await untilShown();
  expect(screen.getByTestId("celebration-name")).toHaveTextContent("Längsta 3 km");
  expect(confetti("big")).not.toBeOnTheScreen();
});

it("makes more of the highest level, which has no next", async () => {
  mockReduceMotion = true;
  await show(unlocked("weeks.52", "weeks"));

  await untilShown();
  expect(screen.getByText("Högsta nivån!")).toBeOnTheScreen();
  expect(screen.queryByTestId("celebration-next")).not.toBeOnTheScreen();
});

it("walks along the own trail, in the band's colours, to a new milestone, and leads on to it", async () => {
  mockReduceMotion = true;
  await show({ ...milestone(150), unlockedAt: "2026-12-05T10:00:00Z", kmTotalAtUnlock: 151 });

  await untilShown();
  const picture = within(screen.getByTestId("celebration-picture"));
  expect(picture.getByTestId("milestone-150-reached")).toBeOnTheScreen();
  expect(picture.getByTestId("own-trail-you")).toHaveProp("stroke", {
    type: 0,
    payload: processColor(AppDefaultTheme.colors.primary),
  });
  expect(screen.getByText("150 km totalt")).toBeOnTheScreen();

  await user.press(screen.getByRole("button", { name: "Se din led" }));

  expect(mockOpenRoute).toHaveBeenCalledWith(
    "/(tabs)/(profile-stack)/achievements",
    undefined,
    "navigation",
    expect.any(String),
  );
  expect(screen.queryByTestId("badge-celebration")).not.toBeOnTheScreen();
});

it("lights up a new box in the grid, and counts it though the badges were read before the walk", async () => {
  await show(boxBadge("medium.long", { Norra: 11.5 }, "2026-12-05T10:00:00Z"));

  await untilShown();
  expect(screen.getByText("Ny ruta: Lång · Medel")).toBeOnTheScreen();
  expect(screen.getByText("11,5 km i ett svep!")).toBeOnTheScreen();
  expect(screen.getByText("1 av 18 rutor")).toBeOnTheScreen();
  const { primary, onPrimaryContainer } = AppDefaultTheme.colors;
  expect(screen.getByTestId("mini-oneshot.medium.long")).toHaveStyle({ backgroundColor: primary });
  expect(screen.getByTestId("mini-oneshot.hard.long")).toHaveStyle({ borderColor: onPrimaryContainer });
  expect(confetti("small")).toBeOnTheScreen();
});

it("leaves out the count for a secret box, which is not in it", async () => {
  await show({ ...boxBadge("hard.extreme", { Norra: 42 }, "2026-12-05T10:00:00Z"), secret: true });

  await untilShown();
  expect(screen.getByText("Ny ruta: Extrem · Svår")).toBeOnTheScreen();
  expect(screen.queryByText(/rutor$/)).not.toBeOnTheScreen();
});

it("gives no length when it cannot tell which of two walked trails filled the box", async () => {
  const box = boxBadge("easy.mid", { Norra: 6, Södra: 9 }, "2026-12-05T10:00:00Z");
  await show({ ...box, boxTrails: box.boxTrails?.map((trail) => ({ ...trail, completed: true })) });

  await untilShown();
  expect(screen.getByText("Ny ruta: Mellan · Lätt")).toBeOnTheScreen();
  expect(screen.queryByText(/i ett svep!/)).not.toBeOnTheScreen();
});

it("shows several badges of one walk in one dialog, a family by its highest level", async () => {
  await show(HIKES, longest(1), longest(2), longest(3));

  await untilShown();
  expect(screen.getByText("4 nya märken!")).toBeOnTheScreen();
  expect(screen.getByText("1 tur")).toBeOnTheScreen();
  expect(within(screen.getByTestId("celebration-distance.longest.3")).getByText("3 nivåer")).toBeOnTheScreen();
  expect(screen.queryByText("Längsta 2 km")).not.toBeOnTheScreen();
  expect(confetti("big")).toBeOnTheScreen();
});

it("sums up the badges of earlier walks, leads to all badges and counts none as unlocked", async () => {
  await show({ ...HIKES, backdated: true }, { ...WEEKS, backdated: true });

  await untilShown();
  expect(screen.getByText("Du har fått 2 märken!")).toBeOnTheScreen();
  expect(screen.getByText("Vecko\u00advandraren 4")).toHaveProp("android_hyphenationFrequency", "normal");
  await user.press(screen.getByRole("button", { name: "Se alla märken" }));

  expect(mockOpenRoute).toHaveBeenCalledWith(
    "/(tabs)/(profile-stack)/all-badges",
    "/(tabs)/(profile-stack)/achievements",
    "navigation",
    expect.any(String),
  );
  expect(mockMarkSeen).toHaveBeenCalledWith(["hikes.count.1", "weeks.4"]);
  expect(mockTrack).not.toHaveBeenCalled();
});

it("marks the badges as seen, and never shows them again when the app is opened anew", async () => {
  await show(HIKES, WEEKS);
  await pressDone();

  expect(mockMarkSeen).toHaveBeenCalledWith(["hikes.count.1", "weeks.4"]);
  expect(mockTrack.mock.calls).toEqual([
    ["achievements.badge_unlocked", { category: "distance" }],
    ["achievements.badge_unlocked", { category: "time" }],
  ]);

  const fetches = mockGetUnseen.mock.calls.length;
  await act(async () => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });
  await waitFor(() => expect(mockGetUnseen.mock.calls.length).toBeGreaterThan(fetches));
  await drainTimers();
  expect(screen.queryByTestId("badge-celebration")).not.toBeOnTheScreen();
});

it("celebrates the next walk's badges once the first are done", async () => {
  await show(HIKES, unlocked("weeks.4", "weeks", "2026-12-06T10:00:00Z"));

  await pressDone();

  expect(await screen.findByText("Vecko\u00advandraren 4")).toBeOnTheScreen();
  expect(mockMarkSeen.mock.calls).toEqual([[["hikes.count.1"]]]);
});

it("keeps quiet in the middle of a walk, and leaves the badges unseen", async () => {
  mockHikeInProgress = { status: "paused" };
  await show(WEEKS);
  await drainTimers();

  expect(screen.queryByTestId("badge-celebration")).not.toBeOnTheScreen();
  expect(mockMarkSeen).not.toHaveBeenCalled();
});

it("leaves a badge this version does not know unseen, for an updated app to celebrate", async () => {
  await show(unlocked("adventure.picky", "adventure-picky"), WEEKS);
  await pressDone();

  expect(mockMarkSeen.mock.calls).toEqual([[["weeks.4"]]]);
});

describe("a new title", () => {
  // keep-comment: a user who shows Ledsamlaren walks at night
  async function showQuestion() {
    mockEarlier = [TRAIL];
    await show(NIGHT);
    await pressDone();
    await screen.findByTestId("title-celebration");
  }

  it("is asked about after its badge, and shown by the user's name", async () => {
    mockSelectedTitle = TRAIL.key;
    await showQuestion();

    expect(screen.queryByTestId("badge-celebration")).not.toBeOnTheScreen();
    expect(screen.getByText("Ny titel!")).toBeOnTheScreen();
    const preview = within(screen.getByTestId("title-preview"));
    expect(preview.getByText("stigfinnaren")).toBeOnTheScreen();
    expect(preview.getByText("Nattugglan")).toBeOnTheScreen();
  });

  it("is used when the user says so", async () => {
    mockSelectedTitle = TRAIL.key;
    mockChooseTitle.mockResolvedValue({ enabled: true, selectedTitleKey: NIGHT.key });
    await showQuestion();

    await user.press(screen.getByRole("button", { name: "Använd titeln" }));

    await waitFor(() => expect(mockChooseTitle.mock.calls).toEqual([["time.night"]]));
    expect(screen.queryByTestId("title-celebration")).not.toBeOnTheScreen();
  });

  it.each([
    ["the one shown is kept", TRAIL.key, "Behåll Ledsamlaren"],
    ["the user without a title waits", null, "Inte nu"],
  ])("changes nothing when %s", async (_case, selected, button) => {
    mockSelectedTitle = selected;
    await showQuestion();

    await user.press(screen.getByRole("button", { name: button }));

    expect(screen.queryByTestId("title-celebration")).not.toBeOnTheScreen();
    expect(mockChooseTitle).not.toHaveBeenCalled();
  });

  it("is asked about also when the user goes on to the badges", async () => {
    mockEarlier = [TRAIL];
    await show(NIGHT);
    await untilShown();

    await user.press(screen.getByRole("button", { name: "Se alla märken" }));

    expect(await screen.findByTestId("title-celebration")).toBeOnTheScreen();
    expect(mockOpenRoute).toHaveBeenCalled();
  });

  it("is not asked about when the user already shows it", async () => {
    mockEarlier = [TRAIL];
    mockSelectedTitle = NIGHT.key;
    await show(NIGHT);
    await pressDone();

    expect(screen.queryByTestId("title-celebration")).not.toBeOnTheScreen();
  });

  const EXTREME_BOX = {
    ...boxBadge("hard.extreme", { Norra: 42 }, "2026-12-05T10:00:00Z"),
    titleKey: "oneshot.extreme",
  };

  it.each([
    ["one badge", [NIGHT], "Nattugglan"],
    ["several badges", [NIGHT, HIKES], "Nattugglan"],
    ["a box", [EXTREME_BOX], "Den uthålliga"],
  ])("is told of but not asked about when it is the first, with %s", async (_case, badges: Achievement[], name) => {
    mockSelectedTitle = badges[0]?.titleKey ?? null;
    await show(...badges);
    await untilShown();

    expect(within(screen.getByTestId("first-title")).getByText(name)).toBeOnTheScreen();
    await user.press(screen.getByRole("button", { name: "Klar" }));

    expect(screen.queryByTestId("title-celebration")).not.toBeOnTheScreen();
  });

  it("is asked about when the user has no other but the server chose none", async () => {
    await show(NIGHT);
    await pressDone();

    expect(await screen.findByTestId("title-celebration")).toBeOnTheScreen();
  });

  it("is not called the first when the user has others", async () => {
    mockEarlier = [TRAIL];
    mockSelectedTitle = NIGHT.key;
    await show(NIGHT);
    await untilShown();

    expect(screen.queryByTestId("first-title")).not.toBeOnTheScreen();
  });
});

it("asks nothing while achievements are off", async () => {
  mockEnabled = false;
  await show(WEEKS);
  await drainTimers();

  expect(mockGetUnseen).not.toHaveBeenCalled();
});
