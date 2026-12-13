// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { settle } from "@/test/flush";
import { resendVerification, verifyEmailCode } from "@/api/auth";
import { ApiError } from "@/api/core/api-error";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent, waitFor } from "@testing-library/react-native";
import VerifyEmailScreen from "@/app/(tabs)/(profile-stack)/verify-email";

const user = userEvent.setup();

const mockVerify = jest.mocked(verifyEmailCode);
const mockResend = jest.mocked(resendVerification);
const mockReplace = jest.fn();

let mockParams: { email?: string } = { email: "vandrare@example.com" };

jest.mock("@/api/auth");

jest.mock("expo-router", () => ({
  router: { replace: (...args: unknown[]) => mockReplace(...args) },
  useLocalSearchParams: () => mockParams,
  Link: ({ children }: { children: React.ReactNode }) => children,
}));

beforeEach(() => {
  jest.useRealTimers();
  mockParams = { email: "vandrare@example.com" };
  mockVerify.mockResolvedValue(undefined);
  mockResend.mockResolvedValue(undefined);
});

async function enterCode(code: string) {
  await user.paste(screen.getByLabelText("Kod"), code);
}

async function submit() {
  await user.press(screen.getByRole("button", { name: "Bekräfta" }));
}

describe("entering the code", () => {
  it("sends the code together with the address it was registered for", async () => {
    await renderWithProviders(<VerifyEmailScreen />);

    await enterCode("123456");
    await submit();

    await waitFor(() => expect(mockVerify).toHaveBeenCalledWith("vandrare@example.com", "123456"));
  });

  it("accepts a pasted code with a space around it", async () => {
    await renderWithProviders(<VerifyEmailScreen />);

    await enterCode(" 123456");
    await submit();

    await waitFor(() => expect(mockVerify).toHaveBeenCalledWith("vandrare@example.com", "123456"));
  });

  it("sends the user to login once the address is confirmed", async () => {
    await renderWithProviders(<VerifyEmailScreen />);

    await enterCode("123456");
    await submit();

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("./login"));
  });

  it.each(["12345", "abcdef", ""])("refuses %p without calling the backend", async (code) => {
    await renderWithProviders(<VerifyEmailScreen />);

    await enterCode(code);
    await submit();

    await screen.findByTestId("verify-email-code-error");
    expect(mockVerify).not.toHaveBeenCalled();
  });

  // Each backend code gets its own message: "wrong code" and "ask for a new mail" are
  // different instructions, and showing the first when the second is true strands the user.
  it.each([
    ["invalid-code", "Fel kod. Kontrollera mejlet och försök igen."],
    ["code-expired", "Koden har gått ut. Begär ett nytt mejl."],
    ["too-many-attempts", "För många försök. Begär ett nytt mejl."],
  ])("shows its own message for %s", async (code, message) => {
    mockVerify.mockRejectedValueOnce(new ApiError(code, 400));
    await renderWithProviders(<VerifyEmailScreen />);

    await enterCode("123456");
    await submit();

    await expect(screen.findByTestId("verify-email-code-error")).resolves.toHaveTextContent(message);
    expect(mockReplace).not.toHaveBeenCalled();
  });
});

describe("resending the mail", () => {
  it("asks the backend for a new mail for the registered address", async () => {
    await renderWithProviders(<VerifyEmailScreen />);

    await user.press(screen.getByRole("button", { name: "Skicka mejlet igen" }));

    await waitFor(() => expect(mockResend).toHaveBeenCalledWith("vandrare@example.com"));
  });

  // The backend ignores a resend inside its own cooldown, so a button that stayed pressable
  // would look broken: the user would tap it and no mail would arrive.
  it("goes quiet after a resend and will not send a second one", async () => {
    await renderWithProviders(<VerifyEmailScreen />);

    await user.press(screen.getByRole("button", { name: "Skicka mejlet igen" }));
    await waitFor(() => expect(screen.getByTestId("verify-email-resend")).toBeDisabled());

    await user.press(screen.getByRole("button", { name: "Skicka igen om 60 s" }));
    await settle();

    expect(mockResend).toHaveBeenCalledTimes(1);
  });
});

// Landing here without an address — a deep link, or a restored screen — must not produce a
// request with "undefined" in it.
describe("without a registered address", () => {
  beforeEach(() => {
    mockParams = {};
  });

  it("explains itself without naming an address", async () => {
    await renderWithProviders(<VerifyEmailScreen />);

    const intro = screen.getByTestId("verify-email-intro");

    expect(intro).toHaveTextContent(/mejl med en länk och en kod/);
    // The interpolated variant would render the literal "undefined" here.
    expect(intro).not.toHaveTextContent(/undefined/);
  });

  it("offers no resend", async () => {
    await renderWithProviders(<VerifyEmailScreen />);

    expect(screen.getByTestId("verify-email-resend")).toBeDisabled();
  });

  it("sends nothing when the form is submitted", async () => {
    await renderWithProviders(<VerifyEmailScreen />);

    await enterCode("123456");
    await submit();
    await settle();

    expect(mockVerify).not.toHaveBeenCalled();
  });
});
