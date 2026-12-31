// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import TrailPicture from "@/components/trail/walk/trail-picture";
import { APP_THEMES } from "@/constants/theme";
import { renderWithProviders } from "@/test/render";
import { screen } from "@testing-library/react-native";

function picture() {
  return screen.queryByTestId("trail-picture", { includeHiddenElements: true });
}

it.each(APP_THEMES)("draws the trail on a band in the colours of the theme $id", async ({ theme }) => {
  const path = [
    [12.94, 57.72],
    [12.95, 57.73],
  ];
  await renderWithProviders(<TrailPicture path={path} />, { theme });

  expect(picture()).toHaveStyle({ backgroundColor: theme.colors.primaryContainer });
});

it("leaves the band out while the trail has no line", async () => {
  await renderWithProviders(<TrailPicture path={[]} />);

  expect(picture()).not.toBeOnTheScreen();
});
