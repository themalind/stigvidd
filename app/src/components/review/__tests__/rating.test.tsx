// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { screen } from "@testing-library/react-native";
import { Rating } from "@/components/review/rating";
import { renderWithProviders } from "@/test/render";

it("reads the stars out with one decimal", async () => {
  await renderWithProviders(<Rating averageRating={4.25} variant="stars" starColor="black" />);

  expect(screen.getByLabelText("4.3 av 5 stjärnor")).toBeOnTheScreen();
});
