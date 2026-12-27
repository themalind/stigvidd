// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { settle } from "@/test/flush";
import { loginReturnPathAtom } from "@/atoms/auth-atoms";
import LoginScreen from "@/components/auth/login-screen";
import { BORDER_RADIUS } from "@/constants/constants";
import { AppDefaultTheme } from "@/constants/theme";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent } from "@testing-library/react-native";
import { Dimensions } from "react-native";

const user = userEvent.setup();

const mockLogin = jest.fn();
const mockPush = jest.fn();
const mockNavigate = jest.fn();

jest.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ login: mockLogin }),
}));

jest.mock("expo-router", () => ({
  router: {
    push: (...args: unknown[]) => mockPush(...args),
    navigate: (...args: unknown[]) => mockNavigate(...args),
  },
  Link: ({ children }: { children: React.ReactNode }) => children,
}));

// keep-comment: the real module reaches Keycloak on import; the subclassing mirrors it, so the screen must check the narrower class first
jest.mock("@/services/keycloak-auth", () => {
  class InvalidCredentialsError extends Error {}
  class AccountNotVerifiedError extends InvalidCredentialsError {}
  return { InvalidCredentialsError, AccountNotVerifiedError };
});

// eslint-disable-next-line @typescript-eslint/no-require-imports -- keep-comment: reads the mocked classes above
const { InvalidCredentialsError, AccountNotVerifiedError } = require("@/services/keycloak-auth");

const WIDTH = Dimensions.get("screen").width;

async function fillForm({ email = "vandrare@example.com", password = "hemligt123" } = {}) {
  await user.type(screen.getByLabelText("Epost"), email);
  await user.type(screen.getByLabelText("Lösenord"), password);
}

// keep-comment: validation and the login call resolve on microtasks, so they are flushed, not waited for
async function submit() {
  await user.press(screen.getByRole("button", { name: "Logga in" }));
  await settle();
}

beforeEach(() => {
  mockLogin.mockResolvedValue(undefined);
});

it("logs in with what was typed", async () => {
  await renderWithProviders(<LoginScreen />);

  await fillForm();
  await submit();

  expect(mockLogin).toHaveBeenCalledWith("vandrare@example.com", "hemligt123");
});

it("logs in without the space the keyboard left after the address, and suggests no words there", async () => {
  await renderWithProviders(<LoginScreen />);

  expect(screen.getByTestId("login-email")).toHaveProp("autoCorrect", false);
  await fillForm({ email: "vandrare@example.com " });
  await submit();

  expect(mockLogin).toHaveBeenCalledWith("vandrare@example.com", "hemligt123");
});

it("names the field each validation message belongs to", async () => {
  await renderWithProviders(<LoginScreen />);

  await submit();

  expect(screen.getByTestId("login-email-error")).toHaveTextContent("Du måste ange en e-post");
  expect(screen.getByTestId("login-password-error")).toHaveTextContent("Ange ett lösenord");
  expect(mockLogin).not.toHaveBeenCalled();
});

it("rejects an address that is not one", async () => {
  await renderWithProviders(<LoginScreen />);

  await fillForm({ email: "vandrare-utan-snabel" });
  await submit();

  expect(screen.getByTestId("login-email-error")).toHaveTextContent("Ange en giltig e-post");
  expect(mockLogin).not.toHaveBeenCalled();
});

it("rejects a password shorter than eight characters", async () => {
  await renderWithProviders(<LoginScreen />);

  await fillForm({ password: "kort" });
  await submit();

  expect(screen.getByTestId("login-password-error")).toHaveTextContent("Lösenordet måste vara minst 8 tecken");
  expect(mockLogin).not.toHaveBeenCalled();
});

it("tells a wrong password apart from a failing login service", async () => {
  mockLogin.mockRejectedValueOnce(new InvalidCredentialsError());
  await renderWithProviders(<LoginScreen />);

  await fillForm();
  await submit();
  expect(screen.getByTestId("login-error")).toHaveTextContent("Fel e-post eller lösenord.");

  mockLogin.mockRejectedValueOnce(new Error("504"));
  await submit();
  expect(screen.getByTestId("login-error")).toHaveTextContent("Inloggning misslyckades. Försök igen.");
});

// keep-comment: Keycloak answers an unverified (disabled) account with the same invalid_grant as a wrong password
it("sends a user whose address is not yet verified to the verification screen", async () => {
  mockLogin.mockRejectedValueOnce(new AccountNotVerifiedError());
  await renderWithProviders(<LoginScreen />);

  await fillForm();
  await submit();

  expect(mockPush).toHaveBeenCalledWith({
    pathname: "./verify-email",
    params: { email: "vandrare@example.com" },
  });
  expect(screen.queryByTestId("login-error")).not.toBeOnTheScreen();
});

// keep-comment: AccountNotVerifiedError extends InvalidCredentialsError, so this guards the order of the checks
it("does not send an ordinary wrong password to the verification screen", async () => {
  mockLogin.mockRejectedValueOnce(new InvalidCredentialsError());
  await renderWithProviders(<LoginScreen />);

  await fillForm();
  await submit();

  expect(screen.getByTestId("login-error")).toHaveTextContent("Fel e-post eller lösenord.");
  expect(mockPush).not.toHaveBeenCalled();
});

it("clears the previous failure when the form is submitted again", async () => {
  mockLogin.mockRejectedValueOnce(new InvalidCredentialsError());
  await renderWithProviders(<LoginScreen />);

  await fillForm();
  await submit();
  expect(screen.getByTestId("login-error")).toBeOnTheScreen();

  await submit();
  expect(mockLogin).toHaveBeenCalledTimes(2);
  expect(screen.queryByTestId("login-error")).not.toBeOnTheScreen();
});

it("offers a back button only where the caller asked for one", async () => {
  const { rerender } = await renderWithProviders(<LoginScreen />);
  expect(screen.queryByTestId("back-button")).not.toBeOnTheScreen();

  await rerender(<LoginScreen showBackButton />);
  expect(screen.getByTestId("back-button")).toBeOnTheScreen();
});

it("opens the settings from the gear", async () => {
  await renderWithProviders(<LoginScreen />);

  await user.press(screen.getByRole("button", { name: "Inställningar" }));

  expect(mockNavigate).toHaveBeenCalledWith("/(tabs)/(profile-stack)/guest/settings");
});

it("keeps the error message inside the field column", async () => {
  await renderWithProviders(<LoginScreen />);

  await submit();
  const message = screen.getByTestId("login-email-error");

  expect(message).toHaveStyle({
    color: AppDefaultTheme.colors.onErrorContainer,
    backgroundColor: AppDefaultTheme.colors.errorContainer,
    borderRadius: BORDER_RADIUS,
  });
});

it("sizes the card and its button against the screen width", async () => {
  await renderWithProviders(<LoginScreen />);

  expect(screen.getByTestId("login-field-column")).toHaveStyle({ width: WIDTH * 0.65 });
  // keep-comment: Paper's Surface puts layout on the outer layer, colour and radius on the inner
  expect(screen.getByTestId("login-submit-container-outer-layer")).toHaveStyle({ width: WIDTH * 0.5 });
  expect(screen.getByTestId("login-submit-container")).toHaveStyle({ borderRadius: BORDER_RADIUS });
});

it("returns to the screen whose sign-in prompt led here, once", async () => {
  const { store } = await renderWithProviders(<LoginScreen />, {
    initialAtoms: [[loginReturnPathAtom, "/events/event/ev1"]],
  });

  await fillForm();
  await submit();

  expect(mockNavigate).toHaveBeenCalledWith("/events/event/ev1");
  expect(store.get(loginReturnPathAtom)).toBeNull();
});

it("keeps the return for the next try when the login fails", async () => {
  mockLogin.mockRejectedValueOnce(new InvalidCredentialsError());
  const { store } = await renderWithProviders(<LoginScreen />, {
    initialAtoms: [[loginReturnPathAtom, "/events/event/ev1"]],
  });

  await fillForm();
  await submit();

  expect(mockNavigate).not.toHaveBeenCalled();
  expect(store.get(loginReturnPathAtom)).toBe("/events/event/ev1");
});

it("stays put after a login that no prompt asked to return from", async () => {
  await renderWithProviders(<LoginScreen />);

  await fillForm();
  await submit();

  expect(mockNavigate).not.toHaveBeenCalled();
});
