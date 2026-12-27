// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { MeasuredLayout, measureLayout } from "@/test/layout";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent, waitFor } from "@testing-library/react-native";
import { ComponentProps } from "react";
import RecordingControls from "../recording-controls";

jest.mock("../save-hike-modal", () => () => null);
jest.mock("../recording-info-dialog", () => () => null);

interface State {
  startBusy?: boolean;
  slim?: boolean;
  isTracking?: boolean;
  hasData?: boolean;
  discard?: ComponentProps<typeof RecordingControls>["discard"];
  saveLabel?: string;
  resumeLabel?: string;
  onReset?: () => Promise<void>;
}

const TRAIL_WALK: State = {
  slim: true,
  saveLabel: "Spara så långt",
  resumeLabel: "Fortsätt gå",
  discard: {
    label: "Släng turen",
    title: "Vill du slänga turen?",
    question: "Det du har gått sparas inte.",
    keepLabel: "Behåll turen",
  },
};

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

// keep-comment: a reused view keeps the lone button's width on the phone, and the other two get too little room
it.each([
  { recording: "a plain recording", state: {}, first: "recorder-reset" },
  { recording: "a trail walk", state: TRAIL_WALK, first: "recorder-save" },
])("draws the paused buttons of $recording as new views, not the pause button's", async ({ state, first }) => {
  const { rerender } = await show({ ...state, isTracking: true, hasData: true });
  const pause = screen.getByTestId("recorder-pause");

  await rerender(controls({ ...state, hasData: true }));

  expect(screen.getByTestId(first)).not.toBe(pause);
});

it.each(["Nollställ", "Spara", "Återuppta"])("shrinks %s to fit its button when the font is large", async (label) => {
  await show({ slim: true, hasData: true });

  const text = screen.getByText(label);
  expect(text.props).toMatchObject({ numberOfLines: 1, adjustsFontSizeToFit: true });
  expect(text).toHaveStyle({ flexShrink: 1 });
});

describe("a trail walk's paused buttons", () => {
  it("throws the walk away only after a yes", async () => {
    const onReset = jest.fn().mockResolvedValue(undefined);
    await show({ ...TRAIL_WALK, hasData: true, onReset });
    const user = userEvent.setup();

    await user.press(screen.getByRole("button", { name: "Släng turen" }));
    expect(screen.getByText("Det du har gått sparas inte.")).toBeOnTheScreen();
    await user.press(screen.getByRole("button", { name: "Behåll turen" }));
    await waitFor(() => expect(screen.queryByText("Det du har gått sparas inte.")).not.toBeOnTheScreen());
    expect(onReset).not.toHaveBeenCalled();

    await user.press(screen.getByRole("button", { name: "Släng turen" }));
    await user.press(screen.getByTestId("alert-dialog-confirm"));
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it.each([
    { when: "before the start", state: {} },
    { when: "while recording", state: { isTracking: true, hasData: true } },
  ])("offers nothing to throw away $when", async ({ state }) => {
    await show({ ...TRAIL_WALK, ...state });

    expect(screen.queryByTestId("recorder-discard")).not.toBeOnTheScreen();
  });
});

// keep-comment: the room the buttons get on a small, a common and a large phone, with the screen's 16 px at each side
describe.each([320, 360, 430])("on a phone %i px wide", (phone) => {
  const room = phone - 32;

  async function measure(state: State, fontScale?: number): Promise<MeasuredLayout> {
    await show(state);
    return measureLayout(screen.getByTestId("recorder-controls"), room, fontScale);
  }

  it.each([
    { size: "the usual text size", fontScale: 1 },
    { size: "double text size", fontScale: 2 },
  ])("puts save and keep walking side by side with discard below, at $size", async ({ fontScale }) => {
    const { rect } = await measure({ ...TRAIL_WALK, hasData: true }, fontScale);
    const save = rect("recorder-save");
    const resume = rect("recorder-resume");
    const discard = rect("recorder-discard");
    const half = (room - 12) / 2;

    expect(save).toMatchObject({ left: 0, top: 0, width: half, height: 44 });
    expect(resume).toMatchObject({ left: half + 12, top: 0, width: half, height: 44 });
    expect(discard.top).toBe(48);
    expect(discard.height).toBeGreaterThanOrEqual(38);
    expect(discard.width).toBeLessThanOrEqual(room);
    expect(Math.abs((discard.left + discard.right) / 2 - room / 2)).toBeLessThanOrEqual(1);
    expect(rect("recorder-controls")).toMatchObject({ width: room, height: discard.bottom });
  });

  it("has room for the whole text of a trail walk's paused buttons", async () => {
    const { text } = await measure({ ...TRAIL_WALK, hasData: true });

    expect(["Spara så långt", "Fortsätt gå", "Släng turen"].filter((label) => !text(label).fits)).toEqual([]);
  });

  it("shares the row evenly between a plain recording's three paused buttons", async () => {
    const { rect } = await measure({ hasData: true });
    const buttons = ["recorder-reset", "recorder-save", "recorder-resume"].map(rect);
    const third = (room - 24) / 3;

    buttons.forEach((button, index) => {
      expect(button).toMatchObject({ top: 0, height: 60 });
      expect(Math.abs(button.width - third)).toBeLessThanOrEqual(1);
      expect(Math.abs(button.left - index * (third + 12))).toBeLessThanOrEqual(1);
    });
  });

  it.each([
    { button: "recorder-start", state: {} },
    { button: "recorder-pause", state: { isTracking: true, hasData: true } },
  ])("centres a trail walk's $button, and fills the row with a plain recording's", async ({ button, state }) => {
    const slim = (await measure({ ...TRAIL_WALK, ...state })).rect(button);
    expect(slim).toMatchObject({ top: 0, height: 44 });
    expect(slim.width).toBeLessThan(room / 2);
    expect(Math.abs((slim.left + slim.right) / 2 - room / 2)).toBeLessThanOrEqual(1);

    await screen.unmount();
    const plain = (await measure(state)).rect(button);
    expect(plain).toMatchObject({ left: 0, top: 0, width: room, height: 60 });
  });
});

it("cannot be started while the start is busy", async () => {
  await show({ startBusy: true });

  expect(screen.getByTestId("recorder-start")).toBeDisabled();
});
