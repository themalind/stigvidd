// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { APP_THEMES } from "@/constants/theme";
import { renderWithProviders } from "@/test/render";
import { screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import Confetti from "../confetti";

it.each(APP_THEMES)("falls in the colours of the theme $id", async ({ theme }) => {
  await renderWithProviders(<Confetti size="small" from={{ x: 100, y: 200 }} />, { theme });

  const pieces = screen.getByTestId("confetti-small", { includeHiddenElements: true }).children;
  expect(pieces).toHaveLength(18);
  for (const piece of pieces) {
    if (typeof piece === "string") throw new Error("expected a view");
    expect(Object.values(theme.colors)).toContain(StyleSheet.flatten(piece.props.style)?.backgroundColor);
  }
});
