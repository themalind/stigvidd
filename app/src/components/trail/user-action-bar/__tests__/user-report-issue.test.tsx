// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import UserReportIssue from "@/components/trail/user-action-bar/user-report-issue";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent } from "@testing-library/react-native";

const user = userEvent.setup();

const TRAIL_ID = "0a5f0f5e-1f65-4a52-9a2e-1e35a1c9c7b1";

let mockIsAuthenticated = true;
jest.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ isAuthenticated: mockIsAuthenticated }),
}));

let mockUser: { bannedAt?: string | null } | undefined = {};
jest.mock("@/atoms/user-atoms", () => {
  const { atom } = jest.requireActual("jotai");
  return { stigviddUserAtom: atom(() => ({ data: mockUser })) };
});

// The obstacle form is a modal with its own suite; this button only decides when it opens.
jest.mock("@/components/trail/obstacle/trail-obstacle-form", () => {
  const { Text } = jest.requireActual("react-native");
  const ReactActual = jest.requireActual("react");
  return {
    __esModule: true,
    default: ({
      visible,
      trailIdentifier,
      onDismiss,
    }: {
      visible: boolean;
      trailIdentifier: string;
      onDismiss: () => void;
    }) =>
      visible
        ? ReactActual.createElement(Text, { testID: "obstacle-form", onPress: onDismiss }, trailIdentifier)
        : null,
  };
});

beforeEach(() => {
  mockIsAuthenticated = true;
  mockUser = {};
});

describe("UserReportIssue", () => {
  it("offers to report an issue", async () => {
    await renderWithProviders(<UserReportIssue trailIdentifier={TRAIL_ID} />);

    expect(screen.getByText("Rapportera")).toBeOnTheScreen();
    expect(screen.getByTestId("icon-warning-amber")).toBeOnTheScreen();
  });

  it("keeps the form closed until pressed", async () => {
    await renderWithProviders(<UserReportIssue trailIdentifier={TRAIL_ID} />);
    expect(screen.queryByTestId("obstacle-form")).not.toBeOnTheScreen();
  });

  it("opens the form for the trail it belongs to", async () => {
    await renderWithProviders(<UserReportIssue trailIdentifier={TRAIL_ID} />);
    await user.press(screen.getByText("Rapportera"));

    expect(screen.getByTestId("obstacle-form")).toHaveTextContent(TRAIL_ID);
  });

  it("asks a signed-out user to sign in instead of opening the form", async () => {
    mockIsAuthenticated = false;
    await renderWithProviders(<UserReportIssue trailIdentifier={TRAIL_ID} />);
    await user.press(screen.getByText("Rapportera"));

    expect(screen.getByText("Du behöver vara inloggad för att rapportera en händelse.")).toBeOnTheScreen();
    expect(screen.queryByTestId("obstacle-form")).not.toBeOnTheScreen();
  });

  // A ban leaves the screen alone, so the button names the ban rather than the login screen.
  it("tells a banned user why, instead of opening the form", async () => {
    mockUser = { bannedAt: "2026-03-04T10:00:00Z" };
    await renderWithProviders(<UserReportIssue trailIdentifier={TRAIL_ID} />);
    await user.press(screen.getByText("Rapportera"));

    expect(screen.getByText("Du har blivit avstängd")).toBeOnTheScreen();
    expect(screen.queryByTestId("obstacle-form")).not.toBeOnTheScreen();
  });

  it("closes the form when it reports itself done", async () => {
    await renderWithProviders(<UserReportIssue trailIdentifier={TRAIL_ID} />);
    await user.press(screen.getByText("Rapportera"));

    await user.press(screen.getByTestId("obstacle-form"));

    expect(screen.queryByTestId("obstacle-form")).not.toBeOnTheScreen();
  });

  it("can be opened again after closing", async () => {
    await renderWithProviders(<UserReportIssue trailIdentifier={TRAIL_ID} />);
    await user.press(screen.getByText("Rapportera"));
    await user.press(screen.getByTestId("obstacle-form"));
    await user.press(screen.getByText("Rapportera"));

    expect(screen.getByTestId("obstacle-form")).toBeOnTheScreen();
  });
});
