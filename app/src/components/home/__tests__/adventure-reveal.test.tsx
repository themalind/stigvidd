// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import AdventureReveal from "@/components/home/adventure-reveal";
import { AppDarkTheme, AppDefaultTheme } from "@/constants/theme";
import { TrailCard, TrailShortInfoResponse } from "@/data/types";
import { queryAllByType } from "@/test/composites";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { Image } from "expo-image";

const user = userEvent.setup();

let mockCard: { card: TrailCard | null; isLoading: boolean };

jest.mock("@/hooks/trail/useTrailCard", () => ({
  useTrailCard: () => mockCard,
}));

const TRAIL: TrailShortInfoResponse = {
  identifier: "t-1",
  name: "Kypesjön runt",
  trailLength: 5.2,
  accessibility: false,
  classification: 1,
  city: "Borås",
  averageRating: 0,
};

type AppTheme = typeof AppDefaultTheme | typeof AppDarkTheme;

const CARD: TrailCard = {
  identifier: "t-1",
  name: "Kypesjön runt",
  trailLength: 5.2,
  classification: 1,
  isAccessible: false,
  averageRating: 4.2,
  image: { identifier: "img-1", imageUrl: "https://media.example/kype.jpg" },
};

async function show(trail: TrailShortInfoResponse = TRAIL, theme: AppTheme = AppDefaultTheme) {
  const onOpen = jest.fn();
  const onReroll = jest.fn();
  const rendered = await renderWithProviders(<AdventureReveal trail={trail} onOpen={onOpen} onReroll={onReroll} />, {
    theme,
  });
  return { onOpen, onReroll, ...rendered };
}

function images() {
  return queryAllByType(Image);
}

beforeEach(() => {
  mockCard = { card: null, isLoading: false };
});

describe("AdventureReveal", () => {
  it("names the trail from the list it was drawn from, before any card arrives", async () => {
    mockCard = { card: null, isLoading: true };
    await show();

    expect(screen.getByText("Kypesjön runt")).toBeOnTheScreen();
    expect(screen.getByText("Borås")).toBeOnTheScreen();
    expect(screen.getByText("5.2 km")).toBeOnTheScreen();
    expect(screen.getByText("Lätt")).toBeOnTheScreen();
  });

  it("shows no image while the card is loading", async () => {
    mockCard = { card: null, isLoading: true };
    await show();

    expect(images()).toHaveLength(0);
  });

  it("shows the photo and rating once the card arrives", async () => {
    mockCard = { card: CARD, isLoading: false };
    await show();

    expect(images()).toHaveLength(1);
    expect(images()[0]?.props.source).toEqual({ uri: "https://media.example/kype.jpg" });
    expect(screen.getByText("★ 4.2")).toBeOnTheScreen();
  });

  // "Inga recensioner" is as wide as a trail name and would squeeze it on a shared row.
  it("never shares the name's line with the rating", async () => {
    mockCard = { card: { ...CARD, averageRating: 0 }, isLoading: false };
    await show();

    expect(screen.getByText("Inga recensioner än")).toBeOnTheScreen();
    // The box a Text lays out in is the nearest View above it, past the composite wrappers.
    let box = screen.getByText("Kypesjön runt").parent;
    while (box && box.type !== "View") {
      box = box.parent;
    }
    if (!box) throw new Error("expected a View around the title");
    expect(StyleSheet.flatten(box.props.style)?.flexDirection).not.toBe("row");
  });

  it("falls back to the placeholder image for a trail with no photo", async () => {
    mockCard = { card: { ...CARD, image: undefined }, isLoading: false };
    await show();

    expect(images()).toHaveLength(1);
    expect(images()[0]?.props.source).not.toEqual({ uri: expect.anything() });
  });

  it("renders the trail without a rating when the card never arrives", async () => {
    // Offline, or a failed fetch: useTrailCard leaves card null and stops loading.
    mockCard = { card: null, isLoading: false };
    await show();

    expect(screen.getByText("Kypesjön runt")).toBeOnTheScreen();
    expect(screen.queryByText(/★/)).not.toBeOnTheScreen();
    // The placeholder stands in, so the card is never an empty box.
    expect(images()).toHaveLength(1);
  });

  it("marks an accessible trail and leaves the badge off an inaccessible one", async () => {
    await show({ ...TRAIL, accessibility: true });
    expect(screen.getByTestId("icon-wheelchair-accessibility")).toBeOnTheScreen();

    await screen.unmount();
    await show({ ...TRAIL, accessibility: false });
    expect(screen.queryByTestId("icon-wheelchair-accessibility")).not.toBeOnTheScreen();
  });

  it("opens the trail from the card and from the button", async () => {
    const first = await show();
    await user.press(screen.getByRole("button", { name: "Kypesjön runt Borås 5.2 km Lätt" }));
    expect(first.onOpen).toHaveBeenCalledTimes(1);

    await user.press(screen.getByRole("button", { name: "Visa leden" }));
    expect(first.onOpen).toHaveBeenCalledTimes(2);
    expect(first.onReroll).not.toHaveBeenCalled();
  });

  it("re-rolls without opening the trail", async () => {
    const { onOpen, onReroll } = await show();

    await user.press(screen.getByRole("button", { name: "Slumpa igen" }));

    expect(onReroll).toHaveBeenCalledTimes(1);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("draws its actions from the theme in both modes", async () => {
    await show(TRAIL, AppDefaultTheme);
    expect(screen.getByTestId("adventure-open")).toHaveStyle({
      backgroundColor: AppDefaultTheme.colors.primary,
    });

    await screen.unmount();
    await show(TRAIL, AppDarkTheme);
    expect(screen.getByTestId("adventure-open")).toHaveStyle({
      backgroundColor: AppDarkTheme.colors.primary,
    });
    expect(screen.getByTestId("adventure-reroll")).toHaveStyle({
      backgroundColor: AppDarkTheme.colors.surfaceVariant,
    });
  });
});
