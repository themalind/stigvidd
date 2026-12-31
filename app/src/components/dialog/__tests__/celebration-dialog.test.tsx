// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import CelebrationDialog from "@/components/dialog/celebration-dialog";
import { defined } from "@/test/defined";
import { MEASURED_RECT, stubMeasureInWindow } from "@/test/measure";
import { renderWithProviders } from "@/test/render";
import { fireEvent, screen } from "@testing-library/react-native";
import { StyleSheet, Text } from "react-native";

function show(title?: string) {
  return renderWithProviders(
    <CelebrationDialog
      testID="party"
      title={title}
      confetti="small"
      seeMore={{ label: "Mer", onPress: jest.fn() }}
      onDone={jest.fn()}
    >
      <Text>Du är framme</Text>
    </CelebrationDialog>,
  );
}

function confetti() {
  return screen.queryByTestId("confetti-small", { includeHiddenElements: true });
}

it("shoots the confetti from the middle of its icon, once the icon has a place", async () => {
  await stubMeasureInWindow();
  await show();
  expect(confetti()).not.toBeOnTheScreen();

  await fireEvent(screen.getByTestId("party-icon"), "layout");

  const piece = defined(confetti()?.children[0], "a piece");
  if (typeof piece === "string") throw new Error("expected a view");
  expect(StyleSheet.flatten(piece.props.style).transform).toEqual(
    expect.arrayContaining([
      { translateX: MEASURED_RECT.x + MEASURED_RECT.width / 2 },
      { translateY: MEASURED_RECT.y + MEASURED_RECT.height / 2 },
    ]),
  );
});

it("cheers when it has no title of its own", async () => {
  jest.spyOn(Math, "random").mockReturnValue(0);
  await show();

  expect(screen.getByRole("header", { name: "Yay!" })).toBeOnTheScreen();
});

it("says its own title instead of a cheer", async () => {
  jest.spyOn(Math, "random").mockReturnValue(0);
  await show("Du hade redan 2 märken!");

  expect(screen.getByText("Du hade redan 2 märken!")).toBeOnTheScreen();
  expect(screen.queryByText("Yay!")).not.toBeOnTheScreen();
});
