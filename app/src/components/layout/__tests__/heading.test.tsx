// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import Heading from "@/components/layout/heading";
import { APP_THEMES } from "@/constants/theme";
import { renderWithProviders } from "@/test/render";
import { screen } from "@testing-library/react-native";

it.each(APP_THEMES)("is a heading in the text colour of the $id theme", async ({ theme }) => {
  await renderWithProviders(<Heading>Inställningar</Heading>, { theme });

  expect(screen.getByRole("header", { name: "Inställningar" })).toHaveStyle({
    fontFamily: "Inter_600SemiBold",
    fontSize: 16,
    color: theme.colors.onBackground,
  });
});

it("takes the room around it from the caller and keeps its own size", async () => {
  await renderWithProviders(<Heading style={{ paddingTop: 15 }}>Inställningar</Heading>);

  expect(screen.getByRole("header")).toHaveStyle({ paddingTop: 15, fontSize: 16 });
});
