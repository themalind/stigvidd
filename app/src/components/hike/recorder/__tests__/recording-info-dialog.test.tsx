// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { renderWithProviders } from "@/test/render";
import { screen } from "@testing-library/react-native";
import RecordingInfoDialog from "../recording-info-dialog";

let mockEnabled = true;
jest.mock("@/hooks/achievements/useAchievementsEnabled", () => ({
  useAchievementsEnabled: () => mockEnabled,
}));

const COUNTS = /Sparade turer räknas till dina achievements/;

it("says that saved walks count, with achievements on", async () => {
  mockEnabled = true;
  await renderWithProviders(<RecordingInfoDialog visible onDismiss={jest.fn()} />);

  expect(screen.getByText(COUNTS)).toBeOnTheScreen();
});

it("says nothing about achievements when they are off", async () => {
  mockEnabled = false;
  await renderWithProviders(<RecordingInfoDialog visible onDismiss={jest.fn()} />);

  expect(screen.getByText(/Inspelningen fortsätter i bakgrunden/)).toBeOnTheScreen();
  expect(screen.queryByText(COUNTS)).not.toBeOnTheScreen();
});
