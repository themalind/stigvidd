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

interface State {
  startBusy?: boolean;
  slim?: boolean;
  isTracking?: boolean;
  hasData?: boolean;
}

function controls(state: State) {
  return (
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
    />
  );
}

function show(state: State) {
  return renderWithProviders(controls(state));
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

// keep-comment: a reused view keeps the lone button's width on the phone, and the other two get too little room
it("draws the paused buttons as new views, not the pause button's", async () => {
  const { rerender } = await show({ slim: true, isTracking: true, hasData: true });
  const pause = screen.getByTestId("recorder-pause");

  await rerender(controls({ slim: true, hasData: true }));

  expect(screen.getByTestId("recorder-reset")).not.toBe(pause);
});

it.each(["Nollställ", "Spara", "Återuppta"])("shrinks %s to fit its button when the font is large", async (label) => {
  await show({ slim: true, hasData: true });

  const text = screen.getByText(label);
  expect(text.props).toMatchObject({ numberOfLines: 1, adjustsFontSizeToFit: true });
  expect(text).toHaveStyle({ flexShrink: 1 });
});

it("cannot be started while the start is busy", async () => {
  await show({ startBusy: true });

  expect(screen.getByTestId("recorder-start")).toBeDisabled();
});
