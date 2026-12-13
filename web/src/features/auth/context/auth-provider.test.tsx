// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import { defined } from "@/testing/defined";
import { createTestQueryClient, renderWithProviders } from "@/testing/render";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import type { AuthUser } from "@/lib/keycloak-auth";
import type { StigviddUser } from "@/features/auth/api/user";
import { AuthProvider } from "./auth-provider";
import { useAuth } from "./auth-context";
import { ProtectedRoute } from "@/features/auth/components/protected-route";

const keycloak = vi.hoisted(() => ({
  getValidAccessToken: vi.fn(),
  logoutKeycloak: vi.fn(),
  passwordGrant: vi.fn(),
  restoreSession: vi.fn(),
  setSessionExpiredHandler: vi.fn(),
}));
vi.mock("@/lib/keycloak-auth", () => keycloak);

const userApi = vi.hoisted(() => ({ getStigviddUser: vi.fn() }));
vi.mock("@/features/auth/api/user", () => userApi);

const logger = vi.hoisted(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }));
vi.mock("@/lib/telemetry", () => ({ logger }));

const admin: AuthUser = { id: "user-1", email: "admin@example.test", username: "admin" };
const profile: StigviddUser = {
  identifier: "abc",
  nickName: "Admin",
  email: "admin@example.test",
};

/** Renders the context so the tests can read and drive it from the outside. */
function Probe() {
  const auth = useAuth();

  return (
    <div>
      <span data-testid="state">
        {auth.isLoading ? "loading" : auth.isAuthenticated ? `signed in as ${auth.user?.username}` : "signed out"}
      </span>
      <span data-testid="profile">{auth.stigviddUser?.nickName ?? "no profile"}</span>
      <button onClick={() => void auth.login("admin@example.test", "hunter2")}>Sign in</button>
      <button onClick={() => void auth.logout()}>Sign out</button>
    </div>
  );
}

function renderAuth() {
  const client = createTestQueryClient();
  client.setQueryData(["cached admin data"], "secret");
  renderWithProviders(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
    { client },
  );
  return client;
}

const state = () => screen.getByTestId("state").textContent;

beforeEach(() => {
  keycloak.restoreSession.mockResolvedValue(null);
  keycloak.passwordGrant.mockResolvedValue(admin);
  keycloak.logoutKeycloak.mockResolvedValue(undefined);
  userApi.getStigviddUser.mockResolvedValue(profile);
});

describe("restoring a session on start-up", () => {
  it("holds at loading until the refresh token has been exchanged", async () => {
    let release: (value: AuthUser | null) => void = () => {};
    keycloak.restoreSession.mockReturnValue(new Promise((resolve) => (release = resolve)));

    renderAuth();

    expect(state()).toBe("loading");
    release(null);
    await waitFor(() => expect(state()).toBe("signed out"));
  });

  it("comes back signed in when the stored session is still good", async () => {
    keycloak.restoreSession.mockResolvedValue(admin);

    renderAuth();

    await waitFor(() => expect(state()).toBe("signed in as admin"));
    expect(screen.getByTestId("profile")).toHaveTextContent("Admin");
  });

  it("comes back signed out when there is nothing stored", async () => {
    renderAuth();

    await waitFor(() => expect(state()).toBe("signed out"));
    expect(userApi.getStigviddUser).not.toHaveBeenCalled();
  });

  // The Keycloak session is the authority; a missing row in our own database must not
  // lock an admin out of the tool.
  it("stays signed in when the backend profile cannot be read", async () => {
    keycloak.restoreSession.mockResolvedValue(admin);
    userApi.getStigviddUser.mockRejectedValue(new Error("HTTP error 404"));

    renderAuth();

    await waitFor(() => expect(state()).toBe("signed in as admin"));
    expect(screen.getByTestId("profile")).toHaveTextContent("no profile");
  });

  it("logs a backend profile that cannot be read", async () => {
    keycloak.restoreSession.mockResolvedValue(admin);
    userApi.getStigviddUser.mockRejectedValue(new Error("HTTP error 404"));

    renderAuth();

    await waitFor(() =>
      expect(logger.warn).toHaveBeenCalledExactlyOnceWith("Profile load failed", {
        errorMessage: "Error: HTTP error 404",
      }),
    );
  });
});

describe("signing in and out", () => {
  it("signs in and loads the profile", async () => {
    const user = userEvent.setup();
    renderAuth();
    await waitFor(() => expect(state()).toBe("signed out"));

    await user.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() => expect(state()).toBe("signed in as admin"));
    expect(keycloak.passwordGrant).toHaveBeenCalledWith("admin@example.test", "hunter2");
    expect(screen.getByTestId("profile")).toHaveTextContent("Admin");
  });

  it("revokes at Keycloak and drops both identities", async () => {
    const user = userEvent.setup();
    keycloak.restoreSession.mockResolvedValue(admin);
    renderAuth();
    await waitFor(() => expect(state()).toBe("signed in as admin"));

    await user.click(screen.getByRole("button", { name: "Sign out" }));

    await waitFor(() => expect(state()).toBe("signed out"));
    expect(keycloak.logoutKeycloak).toHaveBeenCalledOnce();
    expect(screen.getByTestId("profile")).toHaveTextContent("no profile");
  });

  it("empties the query cache, so the next admin never sees the last one's data", async () => {
    const user = userEvent.setup();
    keycloak.restoreSession.mockResolvedValue(admin);
    const client = renderAuth();
    await waitFor(() => expect(state()).toBe("signed in as admin"));

    await user.click(screen.getByRole("button", { name: "Sign out" }));

    await waitFor(() => expect(state()).toBe("signed out"));
    expect(client.getQueryData(["cached admin data"])).toBeUndefined();
  });
});

describe("a session that expires mid-use", () => {
  it("registers a handler with the token layer", async () => {
    renderAuth();

    await waitFor(() => expect(keycloak.setSessionExpiredHandler).toHaveBeenCalled());
    expect(keycloak.setSessionExpiredHandler.mock.calls[0]?.[0]).toBeTypeOf("function");
  });

  // What the handler is for: a refresh that Keycloak genuinely rejects has to flip the
  // app to signed-out, or the admin goes on clicking against a dead session.
  it("drops to signed out when the token layer says the session is gone", async () => {
    keycloak.restoreSession.mockResolvedValue(admin);
    renderAuth();
    await waitFor(() => expect(state()).toBe("signed in as admin"));

    const expire = defined(keycloak.setSessionExpiredHandler.mock.calls[0], "a handler")[0] as () => void;
    expire();

    await waitFor(() => expect(state()).toBe("signed out"));
    expect(screen.getByTestId("profile")).toHaveTextContent("no profile");
  });

  it("empties the query cache when the session expires", async () => {
    keycloak.restoreSession.mockResolvedValue(admin);
    const client = renderAuth();
    await waitFor(() => expect(state()).toBe("signed in as admin"));

    const expire = defined(keycloak.setSessionExpiredHandler.mock.calls[0], "a handler")[0] as () => void;
    expire();

    await waitFor(() => expect(state()).toBe("signed out"));
    expect(client.getQueryData(["cached admin data"])).toBeUndefined();
  });

  it("unregisters the handler on unmount, so a dead provider is not called", async () => {
    const { unmount } = renderWithProviders(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(keycloak.setSessionExpiredHandler).toHaveBeenCalled());

    unmount();

    expect(keycloak.setSessionExpiredHandler).toHaveBeenLastCalledWith(null);
  });
});

/** The SPA's own gate. Everything behind it assumes an authenticated admin. */
describe("ProtectedRoute", () => {
  function renderRoutes() {
    renderWithProviders(
      <AuthProvider>
        <MemoryRouter initialEntries={["/admin"]}>
          <Routes>
            <Route element={<ProtectedRoute />}>
              <Route path="/admin" element={<p>the admin</p>} />
            </Route>
            <Route path="/" element={<p>the login page</p>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );
  }

  it("sends a signed-out visitor to the login page", async () => {
    renderRoutes();

    expect(await screen.findByText("the login page")).toBeInTheDocument();
    expect(screen.queryByText("the admin")).not.toBeInTheDocument();
  });

  it("lets a signed-in admin through", async () => {
    keycloak.restoreSession.mockResolvedValue(admin);

    renderRoutes();

    expect(await screen.findByText("the admin")).toBeInTheDocument();
  });

  // Deciding before the restore has finished would bounce a signed-in admin to the login page on
  // every reload, so while it is loading the gate renders nothing at all.
  it("shows neither while the session is still being restored", () => {
    keycloak.restoreSession.mockReturnValue(new Promise(() => {}));

    renderRoutes();

    expect(screen.queryByText("the admin")).not.toBeInTheDocument();
    expect(screen.queryByText("the login page")).not.toBeInTheDocument();
  });
});
