// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { renderWithProviders } from "@/test/render";
import { screen } from "@testing-library/react-native";
import RecordingControls from "../recording-controls";

jest.mock("../save-hike-modal", () => () => null);
jest.mock("../recording-info-dialog", () => () => null);

function show(state: { startBusy?: boolean; slim?: boolean; isTracking?: boolean; hasData?: boolean }) {
  return renderWithProviders(
    <RecordingControls
      hike={{ segments: [], totalDistance: 0, totalTime: 0 }}
      isTracking={false}
      hasData={false}
      startLabel="Gå leden"
      onStart={jest.fn()}
      onPause={jest.fn()}
      onResume={jest.fn()}
      onReset={jest.fn()}
      {...state}
    />,
  );
}

it("fills the width with the start button", async () => {
  await show({});

  expect(screen.getByTestId("recorder-start")).toHaveStyle({ height: 60, flex: 1 });
});

it.each([
  { button: "recorder-start", state: {} },
  { button: "recorder-pause", state: { isTracking: true, hasData: true } },
])("makes $button low and only as wide as its text when slim", async ({ button, state }) => {
  await show({ slim: true, ...state });

  expect(screen.getByTestId(button)).toHaveStyle({ height: 44 });
  expect(screen.getByTestId(button)).not.toHaveStyle({ flex: 1 });
});

it("lets the three buttons of a paused recording share the width when slim", async () => {
  await show({ slim: true, hasData: true });

  for (const button of ["recorder-reset", "recorder-save", "recorder-resume"]) {
    expect(screen.getByTestId(button)).toHaveStyle({ height: 44, flex: 1 });
  }
});

it("cannot be started while the start is busy", async () => {
  await show({ startBusy: true });

  expect(screen.getByTestId("recorder-start")).toBeDisabled();
});
