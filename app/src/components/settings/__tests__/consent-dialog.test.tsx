// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { screen, userEvent, waitFor } from "@testing-library/react-native";

import { ConsentDialog } from "@/components/settings/consent-dialog";
import sv from "@/i18n/locales/sv.json";
import { getConsent, loadConsent, resetConsent } from "@/services/consent";
import { renderWithProviders } from "@/test/render";

const user = userEvent.setup();

jest.mock("@/services/analytics");

beforeEach(async () => {
  resetConsent();
});

afterEach(() => {
  resetConsent();
});

async function showDialog() {
  const rendered = await renderWithProviders(<ConsentDialog />);
  await loadConsent();
  await expect(screen.findByTestId("consent-dialog")).resolves.toBeOnTheScreen();
  return rendered;
}

// App Review 5.1.1(iv) rejects a "Nej tack" ahead of the location prompt. keep-comment: store policy
it("says nothing about location", async () => {
  await showDialog();

  expect(screen.queryByText(/frågar telefonen|använda din (position|plats)/i)).not.toBeOnTheScreen();
});

it("offers exactly the two statistics answers and no third button", async () => {
  await showDialog();

  // Paper mounts its own backdrop as a pressable; the dialog's real actions are the rest.
  const actions = screen.getAllByRole("button").filter((button) => button.props.accessibilityLabel !== "Stäng rutan");

  expect(actions).toHaveLength(2);
  expect(screen.getByText(sv.privacy.accept)).toBeOnTheScreen();
  expect(screen.getByText(sv.privacy.decline)).toBeOnTheScreen();
});

// useUserLocation waits on the answer rather than on a yes, so a refusal still frees the map.
it("records a refusal as the answer that it is", async () => {
  await showDialog();

  await user.press(screen.getByRole("button", { name: "Nej tack" }));

  await waitFor(async () => expect(getConsent()).resolves.toBe("denied"));
  expect(screen.queryByTestId("consent-dialog")).not.toBeOnTheScreen();
});
