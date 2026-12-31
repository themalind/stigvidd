// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { trackAppState } from "@/test/app-state";
import { renderWithProviders } from "@/test/render";
import { screen } from "@testing-library/react-native";
import MonthKmRow from "../month-km-row";

const now = new Date();
const monthsAgo = (count: number, km: number) => {
  const date = new Date(now.getFullYear(), now.getMonth() - count, 1);
  return { year: date.getFullYear(), month: date.getMonth() + 1, km };
};

async function show(...kmPerMonth: { year: number; month: number; km: number }[]) {
  await renderWithProviders(<MonthKmRow kmPerMonth={kmPerMonth} />);
}

it.each([
  ["more than last month", [monthsAgo(1, 20), monthsAgo(0, 32)], "Mer än förra månaden!"],
  ["as much as last month", [monthsAgo(1, 32), monthsAgo(0, 32)], "Lika långt som förra månaden!"],
  ["more than last year", [monthsAgo(12, 20), monthsAgo(0, 32)], "Mer än samma månad i fjol!"],
  ["as much as last year", [monthsAgo(12, 32), monthsAgo(0, 32)], "Lika långt som samma månad i fjol!"],
])("shows the flame for %s", async (_, kmPerMonth, praise) => {
  await show(...kmPerMonth);

  expect(screen.getByText("Den här månaden: 32 km")).toBeOnTheScreen();
  expect(screen.getByTestId("month-km-flame")).toHaveTextContent(praise);
});

it("shows only the km when the month is behind", async () => {
  await show(monthsAgo(1, 40), monthsAgo(0, 32));

  expect(screen.getByTestId("month-km")).toHaveTextContent("Den här månaden: 32 km");
});

it("rounds down, as the total does", async () => {
  await show(monthsAgo(0, 2.96));

  expect(screen.getByText("Den här månaden: 2,9 km")).toBeOnTheScreen();
});

it("shows 0 km before the first walk of the month", async () => {
  await show();

  expect(screen.getByTestId("month-km")).toHaveTextContent("Den här månaden: 0 km");
});

it("starts over when the app comes back into view in a new month", async () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 31, 12) });
  const comeBack = trackAppState();
  await show({ year: 2026, month: 12, km: 32 });
  expect(screen.getByText("Den här månaden: 32 km")).toBeOnTheScreen();

  jest.setSystemTime(new Date(2027, 0, 1, 8));
  await comeBack();

  expect(screen.getByText("Den här månaden: 0 km")).toBeOnTheScreen();
});
