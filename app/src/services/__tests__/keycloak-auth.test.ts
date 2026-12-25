// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

jest.mock("expo-secure-store", () => ({
  setItemAsync: jest.fn().mockResolvedValue(undefined),
  getItemAsync: jest.fn().mockResolvedValue(null),
  deleteItemAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("jwt-decode", () => ({ jwtDecode: jest.fn() }));

jest.mock("../logger", () => ({
  logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

import { mockFetch, sentRequest } from "@/test/fetch";
import "@/test/keycloak-env";
import * as SecureStore from "expo-secure-store";
import { jwtDecode } from "jwt-decode";
import { logger } from "../logger";
import {
  decodeUser,
  passwordGrant,
  logoutKeycloak,
  getValidAccessToken,
  restoreSession,
  loadTokens,
  clearTokens,
  setSessionExpiredHandler,
  handleUnauthorized,
  resetUnauthorizedCooldown,
  InvalidCredentialsError,
  AccountNotVerifiedError,
  SessionUnavailableError,
  TOKEN_REQUEST_TIMEOUT_MS,
} from "../keycloak-auth";

const TOKEN_ENDPOINT = "https://kc.test/auth/realms/stigvidd/protocol/openid-connect/token";
const LOGOUT_ENDPOINT = "https://kc.test/auth/realms/stigvidd/protocol/openid-connect/logout";

const STORAGE_KEYS = {
  accessToken: "kc_access_token",
  refreshToken: "kc_refresh_token",
  accessExpiresAt: "kc_access_expires_at",
};

const mockSetItem = jest.mocked(SecureStore.setItemAsync);
const mockGetItem = jest.mocked(SecureStore.getItemAsync);
const mockDeleteItem = jest.mocked(SecureStore.deleteItemAsync);
const mockJwtDecode = jest.mocked(jwtDecode);
const mockWarn = jest.mocked(logger.warn);
const mockInfo = jest.mocked(logger.info);

const tokenResponse = {
  access_token: "access-1",
  refresh_token: "refresh-1",
  expires_in: 300,
  refresh_expires_in: 1800,
  token_type: "Bearer",
  id_token: "id-1",
};

/** Load known tokens into the module's in-memory cache via loadTokens(). */
function seedTokens(accessExpiresAtMs: number) {
  mockGetItem.mockImplementation((key: string) => {
    switch (key) {
      case STORAGE_KEYS.accessToken:
        return Promise.resolve("access-1");
      case STORAGE_KEYS.refreshToken:
        return Promise.resolve("refresh-1");
      case STORAGE_KEYS.accessExpiresAt:
        return Promise.resolve(String(accessExpiresAtMs));
      default:
        return Promise.resolve(null);
    }
  });
  return loadTokens();
}

const NOW_MS = 1_000_000_000_000;
const NOW_S = Math.floor(NOW_MS / 1000);

beforeEach(async () => {
  await clearTokens(); // reset the module's in-memory token state between tests
  jest.clearAllMocks(); // keep-comment: clearTokens just called the mocks

  mockGetItem.mockResolvedValue(null);
  mockJwtDecode.mockReturnValue({ sub: "user-1", email: "alice@example.com", preferred_username: "alice" });
  setSessionExpiredHandler(null);
  resetUnauthorizedCooldown();
});

describe("decodeUser", () => {
  it("maps Keycloak claims to the AuthUser shape", () => {
    mockJwtDecode.mockReturnValue({ sub: "user-1", email: "alice@example.com", preferred_username: "alice" });
    expect(decodeUser("token")).toEqual({ id: "user-1", email: "alice@example.com", username: "alice" });
  });

  it("falls back to name when preferred_username is missing", () => {
    mockJwtDecode.mockReturnValue({ sub: "user-1", email: "a@b.se", name: "Alice A" });
    expect(decodeUser("token").username).toBe("Alice A");
  });

  it("uses empty strings when email and username claims are absent", () => {
    mockJwtDecode.mockReturnValue({ sub: "user-1" });
    expect(decodeUser("token")).toEqual({ id: "user-1", email: "", username: "" });
  });
});

describe("passwordGrant", () => {
  it("POSTs the password grant to the token endpoint", async () => {
    mockFetch(200, tokenResponse);
    await passwordGrant("alice@example.com", "password123");

    const { url, init: options } = sentRequest();
    expect(url).toBe(TOKEN_ENDPOINT);
    expect(options.method).toBe("POST");
    const body = options.body as string;
    expect(body).toContain("grant_type=password");
    expect(body).toContain("client_id=stigvidd-app");
    expect(body).toContain("username=alice%40example.com");
    expect(body).toContain("password=password123");
  });

  it("requests the offline_access scope so the refresh token survives long-term", async () => {
    mockFetch(200, tokenResponse);
    await passwordGrant("alice@example.com", "password123");

    const body = sentRequest().body as string;
    expect(body).toContain("offline_access");
  });

  it("persists all three tokens and returns the decoded user", async () => {
    mockFetch(200, tokenResponse);
    const user = await passwordGrant("alice@example.com", "password123");

    expect(mockSetItem).toHaveBeenCalledWith(STORAGE_KEYS.accessToken, "access-1");
    expect(mockSetItem).toHaveBeenCalledWith(STORAGE_KEYS.refreshToken, "refresh-1");
    expect(mockSetItem).toHaveBeenCalledWith(STORAGE_KEYS.accessExpiresAt, expect.any(String));
    expect(user).toEqual({ id: "user-1", email: "alice@example.com", username: "alice" });
  });

  it("decodes the id_token in preference to the access_token", async () => {
    mockFetch(200, tokenResponse);
    await passwordGrant("alice@example.com", "password123");
    expect(mockJwtDecode).toHaveBeenCalledWith("id-1");
  });

  it("falls back to the access_token when no id_token is returned", async () => {
    const { id_token, ...withoutIdToken } = tokenResponse;
    mockFetch(200, withoutIdToken);
    await passwordGrant("alice@example.com", "password123");
    expect(mockJwtDecode).toHaveBeenCalledWith("access-1");
  });

  it("throws InvalidCredentialsError on 401", async () => {
    mockFetch(401);
    await expect(passwordGrant("alice@example.com", "wrong")).rejects.toBeInstanceOf(InvalidCredentialsError);
  });

  it("throws InvalidCredentialsError on 400", async () => {
    mockFetch(400);
    await expect(passwordGrant("alice@example.com", "wrong")).rejects.toBeInstanceOf(InvalidCredentialsError);
  });

  // Keycloak answers a disabled account with the same 400 invalid_grant as a wrong password and
  // separates them only in error_description. An unverified account IS a disabled account here,
  // so losing this distinction tells a user with the right password that it is wrong.
  it("throws AccountNotVerifiedError when Keycloak says the account is disabled", async () => {
    mockFetch(400, { error: "invalid_grant", error_description: "Account disabled" });
    await expect(passwordGrant("alice@example.com", "password123")).rejects.toBeInstanceOf(AccountNotVerifiedError);
  });

  // It extends InvalidCredentialsError so refreshGrant's existing check still ends the session.
  it("makes AccountNotVerifiedError an InvalidCredentialsError too", async () => {
    mockFetch(400, { error: "invalid_grant", error_description: "Account disabled" });
    await expect(passwordGrant("alice@example.com", "password123")).rejects.toBeInstanceOf(InvalidCredentialsError);
  });

  it("still throws plain InvalidCredentialsError for a wrong password", async () => {
    mockFetch(400, { error: "invalid_grant", error_description: "Invalid user credentials" });
    await expect(passwordGrant("alice@example.com", "wrong")).rejects.not.toBeInstanceOf(AccountNotVerifiedError);
  });

  it("falls back to InvalidCredentialsError when the body cannot be read", async () => {
    mockFetch(400, "not json");

    await expect(passwordGrant("alice@example.com", "wrong")).rejects.not.toBeInstanceOf(AccountNotVerifiedError);
  });

  it("throws a generic error (not InvalidCredentialsError) on 500", async () => {
    mockFetch(500);
    await expect(passwordGrant("alice@example.com", "password123")).rejects.not.toBeInstanceOf(InvalidCredentialsError);
  });
});

describe("passwordGrant failure logging", () => {
  const EMAIL = "alice@example.com";
  const PASSWORD = "Hemligt-Lösen-42";

  function everythingLogged(): string {
    return JSON.stringify(Object.values(logger).map((method) => jest.mocked(method).mock.calls));
  }

  it.each([
    ["a wrong password", () => mockFetch(401), { outcome: "invalid_credentials" }],
    [
      "an unverified account",
      () => mockFetch(400, { error: "invalid_grant", error_description: "Account disabled" }),
      { outcome: "account_not_verified" },
    ],
    [
      "an unreachable Keycloak",
      () => {
        jest.spyOn(global, "fetch").mockRejectedValue(new TypeError("Network request failed"));
      },
      { outcome: "network", errorMessage: "Network request failed" },
    ],
    [
      "an unreachable Keycloak through expo/fetch",
      () => {
        jest
          .spyOn(global, "fetch")
          .mockImplementation()
          .mockRejectedValue(new Error("fetch failed: The Internet connection appears to be offline."));
      },
      { outcome: "network", errorMessage: "fetch failed: The Internet connection appears to be offline." },
    ],
    [
      "a Keycloak outage",
      () => mockFetch(503),
      { outcome: "server_error", errorMessage: "Keycloak token request failed: HTTP 503" },
    ],
  ])("logs %s as a failed login, naming neither the email nor the password", async (_case, arrange, context) => {
    arrange();

    await expect(passwordGrant(EMAIL, PASSWORD)).rejects.toBeInstanceOf(Error);

    expect(mockWarn).toHaveBeenCalledWith("Login failed", context);
    expect(everythingLogged()).not.toContain(EMAIL);
    expect(everythingLogged()).not.toContain(PASSWORD);
  });

  it("logs only the name of an unexpected failure, whose message can quote the token response", async () => {
    mockFetch(200, tokenResponse);
    mockJwtDecode.mockImplementationOnce(() => {
      throw new SyntaxError(`Invalid token specified: {"email":"${EMAIL}"}`);
    });

    await expect(passwordGrant(EMAIL, PASSWORD)).rejects.toBeInstanceOf(SyntaxError);

    expect(mockWarn).toHaveBeenCalledWith("Login failed", { outcome: "unexpected", errorName: "SyntaxError" });
    expect(everythingLogged()).not.toContain(EMAIL);
  });

  it("logs a grant that never answers as a timeout", async () => {
    jest.useFakeTimers();
    jest.spyOn(global, "fetch").mockReturnValue(new Promise(() => {}));

    await Promise.all([
      expect(passwordGrant(EMAIL, PASSWORD)).rejects.toThrow("Keycloak request timed out"),
      jest.advanceTimersByTimeAsync(TOKEN_REQUEST_TIMEOUT_MS),
    ]);

    expect(mockWarn).toHaveBeenCalledWith("Login failed", { outcome: "timeout" });
  });

  // The login screen branches on the error class, so logging must hand it back untouched.
  it("rethrows the very error it logged", async () => {
    const failure = new TypeError("Network request failed");
    jest.spyOn(global, "fetch").mockRejectedValue(failure);

    await expect(passwordGrant(EMAIL, PASSWORD)).rejects.toBe(failure);
  });

  it("logs nothing when the login succeeds", async () => {
    mockFetch(200, tokenResponse);

    await passwordGrant(EMAIL, PASSWORD);

    expect(mockWarn).not.toHaveBeenCalled();
    expect(mockInfo).not.toHaveBeenCalled();
  });

  // A wrong password while deleting the account is not a failed sign-in, and must not be counted as one.
  it("logs a failed delete-account re-check apart from a failed login", async () => {
    mockFetch(401);

    await expect(passwordGrant(EMAIL, PASSWORD, "delete-account")).rejects.toBeInstanceOf(InvalidCredentialsError);

    expect(mockInfo).toHaveBeenCalledWith("Delete-account password check failed", { outcome: "invalid_credentials" });
    expect(mockWarn).not.toHaveBeenCalledWith("Login failed", expect.anything());
    expect(everythingLogged()).not.toContain(EMAIL);
    expect(everythingLogged()).not.toContain(PASSWORD);
  });
});

describe("refreshing an expired access token", () => {
  // Resolves to null when the refresh failed, whether the session ended or Keycloak was out of reach.
  async function refreshExpired() {
    jest.spyOn(Date, "now").mockReturnValue(NOW_MS);
    await seedTokens((NOW_S - 10) * 1000);
    return getValidAccessToken().catch(() => null);
  }

  it("persists and returns the fresh token on success", async () => {
    mockFetch(200, tokenResponse);
    const token = await refreshExpired();
    expect(token).toBe("access-1");
    expect(mockSetItem).toHaveBeenCalledWith(STORAGE_KEYS.accessToken, "access-1");
  });

  it("clears tokens and returns null when the refresh token is rejected (invalid_grant)", async () => {
    mockFetch(400);
    const token = await refreshExpired();
    expect(token).toBeNull();
    expect(mockDeleteItem).toHaveBeenCalledWith(STORAGE_KEYS.refreshToken);
  });

  it("invokes the registered session-expired handler when the refresh token is rejected", async () => {
    const handler = jest.fn();
    setSessionExpiredHandler(handler);
    mockFetch(400);
    await refreshExpired();
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("preserves tokens and does not end the session on a transient 5xx failure", async () => {
    const handler = jest.fn();
    setSessionExpiredHandler(handler);
    mockFetch(503);
    const token = await refreshExpired();
    expect(token).toBeNull();
    expect(handler).not.toHaveBeenCalled();
    expect(mockDeleteItem).not.toHaveBeenCalled();
  });

  it("preserves tokens and does not end the session on a network error", async () => {
    const handler = jest.fn();
    setSessionExpiredHandler(handler);
    jest.spyOn(global, "fetch").mockRejectedValue(new Error("network down"));
    const token = await refreshExpired();
    expect(token).toBeNull();
    expect(handler).not.toHaveBeenCalled();
    expect(mockDeleteItem).not.toHaveBeenCalled();
  });

  it("logs a transient failure as unavailable, with the cause but no token", async () => {
    jest.spyOn(global, "fetch").mockRejectedValue(new Error("network down"));
    await refreshExpired();
    expect(mockWarn).toHaveBeenCalledWith("Token refresh failed", {
      outcome: "unavailable",
      reason: "Error: network down",
    });
    expect(JSON.stringify(mockWarn.mock.calls)).not.toContain("refresh-1");
  });

  it("logs a rejected refresh token as expired", async () => {
    mockFetch(400);
    await refreshExpired();
    expect(mockWarn).toHaveBeenCalledWith("Token refresh failed", {
      outcome: "expired",
      reason: "InvalidCredentialsError",
    });
  });

  it("logs a disabled account apart from a dead refresh token", async () => {
    mockFetch(400, { error: "invalid_grant", error_description: "Account disabled" });
    await refreshExpired();
    expect(mockWarn).toHaveBeenCalledWith("Token refresh failed", {
      outcome: "expired",
      reason: "AccountNotVerifiedError",
    });
  });

  // The refresh path has its own line; a dead refresh token is not a failed sign-in.
  it("does not count a failed refresh as a failed login", async () => {
    mockFetch(400);
    await refreshExpired();
    expect(mockWarn).toHaveBeenCalledTimes(1);
    expect(mockWarn).not.toHaveBeenCalledWith("Login failed", expect.anything());
  });

  it("logs a repeated identical failure once", async () => {
    jest.spyOn(global, "fetch").mockRejectedValue(new Error("network down"));
    await refreshExpired();
    await refreshExpired();
    expect(mockWarn).toHaveBeenCalledTimes(1);
  });

  it("logs the same failure again once a refresh has succeeded in between", async () => {
    jest.spyOn(global, "fetch").mockRejectedValue(new Error("network down"));
    await refreshExpired();
    mockFetch(200, tokenResponse);
    await refreshExpired();
    jest.spyOn(global, "fetch").mockRejectedValue(new Error("network down"));
    await refreshExpired();
    expect(mockWarn).toHaveBeenCalledTimes(2);
  });

  it("does not invoke the handler after it has been cleared", async () => {
    const handler = jest.fn();
    setSessionExpiredHandler(handler);
    setSessionExpiredHandler(null);
    mockFetch(400);
    await refreshExpired();
    expect(handler).not.toHaveBeenCalled();
  });
});

describe("logoutKeycloak", () => {
  it("revokes the session at Keycloak and clears tokens when a refresh token exists", async () => {
    await seedTokens((NOW_S + 300) * 1000);
    mockFetch(204);
    await logoutKeycloak();

    const { url, init: options } = sentRequest();
    expect(url).toBe(LOGOUT_ENDPOINT);
    expect(options.body as string).toContain("refresh_token=refresh-1");
    expect(mockDeleteItem).toHaveBeenCalledWith(STORAGE_KEYS.refreshToken);
  });

  it("skips the network revocation but still clears tokens when there is no refresh token", async () => {
    jest.spyOn(global, "fetch").mockImplementation();
    await logoutKeycloak();
    expect(fetch).not.toHaveBeenCalled();
    expect(mockDeleteItem).toHaveBeenCalledWith(STORAGE_KEYS.accessToken);
  });

  it("reports a revoke that could not be sent, without the refresh token", async () => {
    await seedTokens((NOW_S + 300) * 1000);
    jest.spyOn(global, "fetch").mockRejectedValue(new TypeError("Network request failed"));
    await logoutKeycloak();
    expect(mockInfo).toHaveBeenCalledWith("Logout revoke failed", {
      errorMessage: "TypeError: Network request failed",
    });
    expect(JSON.stringify(mockInfo.mock.calls)).not.toContain("refresh-1");
  });

  it("reports a revoke that Keycloak refused", async () => {
    await seedTokens((NOW_S + 300) * 1000);
    mockFetch(400);
    await logoutKeycloak();
    expect(mockInfo).toHaveBeenCalledWith("Logout revoke failed", { errorMessage: "Keycloak logout failed: HTTP 400" });
  });

  it("reports nothing when the revoke succeeds", async () => {
    await seedTokens((NOW_S + 300) * 1000);
    mockFetch(204);
    await logoutKeycloak();
    expect(mockInfo).not.toHaveBeenCalled();
  });

  it("clears tokens even when the revocation request throws", async () => {
    await seedTokens((NOW_S + 300) * 1000);
    jest.spyOn(global, "fetch").mockRejectedValue(new Error("network down"));
    await expect(logoutKeycloak()).resolves.toBeUndefined();
    expect(mockDeleteItem).toHaveBeenCalledWith(STORAGE_KEYS.refreshToken);
  });
});

describe("getValidAccessToken", () => {
  it("returns null when there are no tokens", async () => {
    await expect(getValidAccessToken()).resolves.toBeNull();
  });

  it("returns the cached access token while it is still valid", async () => {
    jest.spyOn(Date, "now").mockReturnValue(NOW_MS);
    await seedTokens((NOW_S + 300) * 1000); // expires well beyond the skew window
    jest.spyOn(global, "fetch").mockImplementation();

    await expect(getValidAccessToken()).resolves.toBe("access-1");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("refreshes and returns a new token when the access token has expired", async () => {
    jest.spyOn(Date, "now").mockReturnValue(NOW_MS);
    await seedTokens((NOW_S - 10) * 1000); // already expired
    mockFetch(200, { ...tokenResponse, access_token: "access-2" });

    await expect(getValidAccessToken()).resolves.toBe("access-2");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("shares a single in-flight refresh between concurrent callers", async () => {
    jest.spyOn(Date, "now").mockReturnValue(NOW_MS);
    await seedTokens((NOW_S - 10) * 1000); // already expired
    mockFetch(200, { ...tokenResponse, access_token: "access-2" });

    const [a, b] = await Promise.all([getValidAccessToken(), getValidAccessToken()]);
    expect(a).toBe("access-2");
    expect(b).toBe("access-2");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("never hands out the expired token when the refresh fails transiently", async () => {
    jest.spyOn(Date, "now").mockReturnValue(NOW_MS);
    await seedTokens((NOW_S - 10) * 1000); // already expired
    jest.spyOn(global, "fetch").mockRejectedValue(new Error("network down"));

    await expect(getValidAccessToken()).rejects.toBeInstanceOf(SessionUnavailableError);
    expect(mockDeleteItem).not.toHaveBeenCalled();
  });

  it("returns null once the refresh token is rejected", async () => {
    jest.spyOn(Date, "now").mockReturnValue(NOW_MS);
    await seedTokens((NOW_S - 10) * 1000); // already expired
    mockFetch(400);

    await expect(getValidAccessToken()).resolves.toBeNull();
  });

  it("gives up on a refresh that never answers, and the next call tries again", async () => {
    jest.useFakeTimers({ now: NOW_MS });
    await seedTokens((NOW_S - 10) * 1000); // already expired
    jest.spyOn(global, "fetch").mockReturnValue(new Promise(() => {}));

    await Promise.all([
      expect(getValidAccessToken()).rejects.toBeInstanceOf(SessionUnavailableError),
      jest.advanceTimersByTimeAsync(TOKEN_REQUEST_TIMEOUT_MS),
    ]);

    mockFetch(200, { ...tokenResponse, access_token: "access-2" });
    await expect(getValidAccessToken()).resolves.toBe("access-2");
  });
});

describe("handleUnauthorized", () => {
  it("refreshes even though the cached token still looks valid", async () => {
    jest.spyOn(Date, "now").mockReturnValue(NOW_MS);
    await seedTokens((NOW_S + 300) * 1000);
    mockFetch(200, { ...tokenResponse, access_token: "access-2" });

    await expect(handleUnauthorized()).resolves.toBe("refreshed");
    await expect(getValidAccessToken()).resolves.toBe("access-2");
  });

  it("ends the session when Keycloak rejects the refresh token", async () => {
    const handler = jest.fn();
    setSessionExpiredHandler(handler);
    jest.spyOn(Date, "now").mockReturnValue(NOW_MS);
    await seedTokens((NOW_S + 300) * 1000);
    mockFetch(400);

    await expect(handleUnauthorized()).resolves.toBe("expired");
    expect(handler).toHaveBeenCalledTimes(1);
    expect(mockDeleteItem).toHaveBeenCalledWith(STORAGE_KEYS.refreshToken);
  });

  it("keeps the session when Keycloak cannot be reached", async () => {
    const handler = jest.fn();
    setSessionExpiredHandler(handler);
    jest.spyOn(Date, "now").mockReturnValue(NOW_MS);
    await seedTokens((NOW_S + 300) * 1000);
    jest.spyOn(global, "fetch").mockRejectedValue(new Error("network down"));

    await expect(handleUnauthorized()).resolves.toBe("unavailable");
    expect(handler).not.toHaveBeenCalled();
    expect(mockDeleteItem).not.toHaveBeenCalled();
  });

  it("reports a 401 right after a successful refresh as rejected instead of refreshing again", async () => {
    const now = jest.spyOn(Date, "now").mockReturnValue(NOW_MS);
    await seedTokens((NOW_S + 300) * 1000);
    mockFetch(200, { ...tokenResponse, access_token: "access-2" });
    await handleUnauthorized();

    now.mockReturnValue(NOW_MS + 1000);
    await expect(handleUnauthorized()).resolves.toBe("rejected");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  // Every 401 inside the cooldown is rejected, and a screen can fire several at once.
  it("logs a burst of rejections inside one cooldown once", async () => {
    const now = jest.spyOn(Date, "now").mockReturnValue(NOW_MS);
    await seedTokens((NOW_S + 300) * 1000);
    mockFetch(200, { ...tokenResponse, access_token: "access-2" });
    await handleUnauthorized();

    now.mockReturnValue(NOW_MS + 1000);
    await handleUnauthorized();
    await handleUnauthorized();

    expect(mockWarn).toHaveBeenCalledTimes(1);
    expect(mockWarn).toHaveBeenCalledWith("Session recovery rejected", { reason: "cooldown" });
  });

  it("logs the rejection again in a later cooldown", async () => {
    const now = jest.spyOn(Date, "now").mockReturnValue(NOW_MS);
    await seedTokens((NOW_S + 300) * 1000);
    mockFetch(200, { ...tokenResponse, access_token: "access-2" });
    await handleUnauthorized();
    now.mockReturnValue(NOW_MS + 1000);
    await handleUnauthorized();

    now.mockReturnValue(NOW_MS + 31_000);
    await expect(handleUnauthorized()).resolves.toBe("refreshed");
    now.mockReturnValue(NOW_MS + 32_000);
    await handleUnauthorized();

    expect(mockWarn.mock.calls.filter(([message]) => message === "Session recovery rejected")).toHaveLength(2);
  });

  it("reports expired without a network call when there is no refresh token", async () => {
    jest.spyOn(global, "fetch").mockImplementation();
    await expect(handleUnauthorized()).resolves.toBe("expired");
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("restoreSession", () => {
  it("returns null when there are no stored tokens", async () => {
    mockGetItem.mockResolvedValue(null);
    jest.spyOn(global, "fetch").mockImplementation();
    await expect(restoreSession()).resolves.toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("returns the user from a still-valid stored access token without refreshing", async () => {
    jest.spyOn(Date, "now").mockReturnValue(NOW_MS);
    await seedTokens((NOW_S + 300) * 1000); // valid well beyond the skew window
    jest.spyOn(global, "fetch").mockImplementation();

    const user = await restoreSession();
    expect(user).toEqual({ id: "user-1", email: "alice@example.com", username: "alice" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("refreshes once through the single-flight path when the stored access token is expired", async () => {
    jest.spyOn(Date, "now").mockReturnValue(NOW_MS);
    await seedTokens((NOW_S - 10) * 1000); // expired
    mockFetch(200, { ...tokenResponse, access_token: "access-2" });

    const user = await restoreSession();
    expect(user).toEqual({ id: "user-1", email: "alice@example.com", username: "alice" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("stays signed in offline, keeping the tokens, when the refresh cannot reach Keycloak", async () => {
    jest.spyOn(Date, "now").mockReturnValue(NOW_MS);
    await seedTokens((NOW_S - 10) * 1000); // expired
    jest.spyOn(global, "fetch").mockRejectedValue(new Error("network down"));

    const user = await restoreSession();
    expect(user).toEqual({ id: "user-1", email: "alice@example.com", username: "alice" });
    expect(mockDeleteItem).not.toHaveBeenCalled();
  });

  it("returns null when the stored refresh token is rejected", async () => {
    jest.spyOn(Date, "now").mockReturnValue(NOW_MS);
    await seedTokens((NOW_S - 10) * 1000); // expired
    mockFetch(400);

    await expect(restoreSession()).resolves.toBeNull();
  });
});

describe("loadTokens / clearTokens", () => {
  it("loadTokens returns the stored refresh token", async () => {
    const { refreshToken } = await seedTokens((NOW_S + 300) * 1000);
    expect(refreshToken).toBe("refresh-1");
  });

  it("keeps tokens issued by this realm", async () => {
    mockJwtDecode.mockReturnValue({ sub: "user-1", iss: "https://kc.test/auth/realms/stigvidd" });
    const { refreshToken } = await seedTokens((NOW_S + 300) * 1000);
    expect(refreshToken).toBe("refresh-1");
    expect(mockDeleteItem).not.toHaveBeenCalled();
  });

  it("discards tokens issued by another realm and restores no session", async () => {
    jest.spyOn(Date, "now").mockReturnValue(NOW_MS);
    mockJwtDecode.mockReturnValue({ sub: "user-1", iss: "https://kc.test/auth/realms/stigvidd-staging" });
    jest.spyOn(global, "fetch").mockImplementation();

    const { refreshToken } = await seedTokens((NOW_S + 300) * 1000);
    expect(refreshToken).toBeNull();
    expect(mockDeleteItem).toHaveBeenCalledWith(STORAGE_KEYS.accessToken);
    expect(mockDeleteItem).toHaveBeenCalledWith(STORAGE_KEYS.refreshToken);
    expect(mockDeleteItem).toHaveBeenCalledWith(STORAGE_KEYS.accessExpiresAt);
    expect(mockInfo).toHaveBeenCalledWith("Discarded tokens from another realm", {
      issuer: "https://kc.test/auth/realms/stigvidd-staging",
    });

    await expect(restoreSession()).resolves.toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("discards the tokens when only the refresh token is from another realm", async () => {
    mockJwtDecode.mockImplementation((token: string) => ({
      sub: "user-1",
      iss: token === "refresh-1" ? "https://kc.test/auth/realms/other" : "https://kc.test/auth/realms/stigvidd",
    }));
    const { refreshToken } = await seedTokens((NOW_S + 300) * 1000);
    expect(refreshToken).toBeNull();
  });

  it("keeps tokens it cannot decode, leaving them to Keycloak", async () => {
    mockJwtDecode.mockImplementation(() => {
      throw new Error("Invalid token specified");
    });
    const { refreshToken } = await seedTokens((NOW_S + 300) * 1000);
    expect(refreshToken).toBe("refresh-1");
  });

  it("clearTokens deletes all three stored keys", async () => {
    await clearTokens();
    expect(mockDeleteItem).toHaveBeenCalledWith(STORAGE_KEYS.accessToken);
    expect(mockDeleteItem).toHaveBeenCalledWith(STORAGE_KEYS.refreshToken);
    expect(mockDeleteItem).toHaveBeenCalledWith(STORAGE_KEYS.accessExpiresAt);
  });
});
