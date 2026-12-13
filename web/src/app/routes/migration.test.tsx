// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { toast } from "sonner";
import { api } from "@/testing/fake-mutator";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiError } from "@/api/mutator";
import { QueryBoundary } from "@/components/query-boundary";
import { defined } from "@/testing/defined";
import { renderWithProviders } from "@/testing/render";

vi.mock("@/api/mutator", () => import("@/testing/fake-mutator"));

const transfer = vi.hoisted(() => ({ exportData: vi.fn(), importData: vi.fn() }));
vi.mock("@/features/migration/api/admin", () => transfer);

vi.mock("@/features/migration/components/user-mapping-card", () => ({
  default: () => <div data-testid="user-mapping-card" />,
}));

vi.mock("sonner", () => import("@/testing/fake-sonner"));

import MigrationPage from "./migration";

const TRANSFER_INFO = "/api/v1/admin/transfer-info";

function transferInfo(sharedServices: boolean) {
  return {
    sharedServices,
    exportIncludesKeycloak: !sharedServices,
    importRestoresKeycloak: !sharedServices,
    importClearsOutbound: sharedServices,
  };
}

async function renderPage() {
  const rendered = renderWithProviders(
    <QueryBoundary>
      <MigrationPage />
    </QueryBoundary>,
  );
  await screen.findByRole("button", { name: /Import and replace/ });
  return rendered;
}

// The confirmation phrase is this host's name, which under jsdom is `localhost`.
const HOST = window.location.hostname;

// The label becomes "Importing…" while the restore is in flight, so the button has to be
// found by either of its two names.
const importButton = () => screen.getByRole("button", { name: /Import and replace|Importing/ });
const confirmBox = () => screen.getByLabelText(/to confirm you want to overwrite/);
const archiveBox = () => screen.getByLabelText(/Migration archive/);

function archive(name = "host.zip") {
  return new File(["zip-bytes"], name, { type: "application/zip" });
}

beforeEach(() => {
  api.reset();
  api.on("GET", TRANSFER_INFO, () => transferInfo(false));
  transfer.exportData.mockResolvedValue(undefined);
  transfer.importData.mockResolvedValue({ message: "Restored 41 trails.", notes: [] });
});

describe("export", () => {
  it("downloads a full export by default", async () => {
    const user = userEvent.setup();
    await renderPage();

    await user.click(screen.getByRole("button", { name: /Export all data/ }));

    await waitFor(() => expect(transfer.exportData).toHaveBeenCalledOnce());
    expect(transfer.exportData).toHaveBeenCalledWith({ anonymize: false });
    expect(toast.success).toHaveBeenCalled();
  });

  it("asks for an anonymized export once the box is ticked", async () => {
    const user = userEvent.setup();
    await renderPage();

    await user.click(screen.getByLabelText(/Anonymize personal data/));
    await user.click(screen.getByRole("button", { name: /Export anonymized data/ }));

    await waitFor(() => expect(transfer.exportData).toHaveBeenCalledWith({ anonymize: true }));
  });

  it("reports a failed export rather than a finished one", async () => {
    const user = userEvent.setup();
    transfer.exportData.mockRejectedValue(new Error("Export failed (HTTP 500)"));
    await renderPage();

    await user.click(screen.getByRole("button", { name: /Export all data/ }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Export failed (HTTP 500)"));
    expect(toast.success).not.toHaveBeenCalled();
  });
});

/**
 * Import overwrites the database, the media and the Keycloak realm on this host. The
 * operator has to name the host to arm it, and that arming is the only thing standing
 * between a stray click and losing everything.
 */
describe("what this host does on import", () => {
  it("warns a primary host that Keycloak is overwritten", async () => {
    await renderPage();

    expect(await screen.findByText(/overwrites ALL data on this host/)).toBeInTheDocument();
  });

  it("tells a shared-services host that Keycloak is left alone and outbound is cleared", async () => {
    api.on("GET", TRANSFER_INFO, () => transferInfo(true));
    await renderPage();

    expect(await screen.findByText(/Keycloak users in the archive are not/)).toBeInTheDocument();
    expect(screen.queryByText(/overwrites ALL data on this host/)).not.toBeInTheDocument();
  });

  it("shows the server's notes beside its message", async () => {
    const user = userEvent.setup();
    transfer.importData.mockResolvedValue({
      message: "Import complete.",
      notes: ["Keycloak users were not restored."],
    });
    await renderPage();
    await user.upload(archiveBox(), archive());
    await user.type(confirmBox(), HOST);

    await user.click(importButton());

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        "Import complete.",
        expect.objectContaining({ description: "Keycloak users were not restored." }),
      ),
    );
  });
});

describe("the import arming gate", () => {
  it("is dead on arrival", async () => {
    await renderPage();

    expect(importButton()).toBeDisabled();
  });

  it("stays dead with an archive but no confirmation", async () => {
    const user = userEvent.setup();
    await renderPage();

    await user.upload(archiveBox(), archive());

    expect(importButton()).toBeDisabled();
  });

  it("stays dead with the confirmation but no archive", async () => {
    const user = userEvent.setup();
    await renderPage();

    await user.type(confirmBox(), HOST);

    expect(importButton()).toBeDisabled();
  });

  it("refuses a confirmation that is merely close", async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.upload(archiveBox(), archive());

    await user.type(confirmBox(), `${HOST} `);

    expect(importButton()).toBeDisabled();
  });

  it("refuses a confirmation in the wrong case", async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.upload(archiveBox(), archive());

    await user.type(confirmBox(), HOST.toUpperCase());

    expect(importButton()).toBeDisabled();
  });

  it("arms only on the archive and the host's own name together", async () => {
    const user = userEvent.setup();
    await renderPage();

    await user.upload(archiveBox(), archive());
    await user.type(confirmBox(), HOST);

    expect(importButton()).toBeEnabled();
  });

  it("disarms again when the confirmation is edited away", async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.upload(archiveBox(), archive());
    await user.type(confirmBox(), HOST);

    await user.type(confirmBox(), "x");

    expect(importButton()).toBeDisabled();
  });

  it("names the host the operator has to type", async () => {
    await renderPage();

    expect(confirmBox()).toHaveAttribute("placeholder", HOST);
  });
});

describe("running the import", () => {
  async function arm() {
    const user = userEvent.setup();
    await renderPage();
    await user.upload(archiveBox(), archive());
    await user.type(confirmBox(), HOST);
  }

  it("sends the archive that was picked", async () => {
    const user = userEvent.setup();
    await arm();

    await user.click(importButton());

    await waitFor(() => expect(transfer.importData).toHaveBeenCalledOnce());
    const [file] = defined(vi.mocked(transfer.importData).mock.calls[0], "an import");
    expect(file).toBeInstanceOf(File);
    expect((file as File).name).toBe("host.zip");
  });

  // Two clicks on a restore that replaces the host must not be two restores.
  it("sends one request however fast the button is clicked twice", async () => {
    const user = userEvent.setup();
    let release: (value: { message: string; notes: string[] }) => void = () => {};
    transfer.importData.mockReturnValue(
      new Promise<{ message: string; notes: string[] }>((resolve) => (release = resolve)),
    );
    await arm();

    await user.click(importButton());

    expect(importButton()).toBeDisabled();
    expect(transfer.importData).toHaveBeenCalledOnce();

    release({ message: "Restored.", notes: [] });
  });

  it("locks the inputs while it runs, so the archive cannot change under it", async () => {
    const user = userEvent.setup();
    let release: (value: { message: string; notes: string[] }) => void = () => {};
    transfer.importData.mockReturnValue(
      new Promise<{ message: string; notes: string[] }>((resolve) => (release = resolve)),
    );
    await arm();

    await user.click(importButton());

    expect(archiveBox()).toBeDisabled();
    expect(confirmBox()).toBeDisabled();

    release({ message: "Restored.", notes: [] });
  });

  it("shows what the server said it restored", async () => {
    const user = userEvent.setup();
    await arm();

    await user.click(importButton());

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Restored 41 trails.", expect.anything()));
  });

  it("disarms after a successful run, so a second click cannot repeat it", async () => {
    const user = userEvent.setup();
    await arm();

    await user.click(importButton());

    await waitFor(() => expect(importButton()).toBeDisabled());
    expect(confirmBox()).toHaveValue("");
  });

  // A failed restore leaves the host in an unknown state; the operator should be able to
  // read the reason and try again without re-arming from scratch.
  it("reports a refusal and does not claim success", async () => {
    const user = userEvent.setup();
    transfer.importData.mockRejectedValue(new Error("Archive was produced by a newer version."));
    await arm();

    await user.click(importButton());

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Archive was produced by a newer version."));
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("stays armed after a failure, rather than silently dropping the archive", async () => {
    const user = userEvent.setup();
    transfer.importData.mockRejectedValue(new Error("HTTP 500"));
    await arm();

    await user.click(importButton());

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(importButton()).toBeEnabled();
    expect(confirmBox()).toHaveValue(HOST);
  });
});

describe("when this host cannot say what an import does", () => {
  it("offers no import at all rather than guessing which warning applies", async () => {
    api.on("GET", TRANSFER_INFO, () => {
      throw new ApiError("Service unavailable", 503);
    });

    renderWithProviders(
      <QueryBoundary>
        <MigrationPage />
      </QueryBoundary>,
    );

    expect(await screen.findByRole("alert")).toHaveTextContent("Service unavailable");
    expect(screen.queryByRole("button", { name: /Import and replace/ })).not.toBeInTheDocument();
  });
});

describe("user mapping", () => {
  it("is offered on a shared-services host", async () => {
    api.on("GET", TRANSFER_INFO, () => transferInfo(true));
    await renderPage();

    expect(screen.getByTestId("user-mapping-card")).toBeInTheDocument();
  });

  it("is not offered on a primary host", async () => {
    await renderPage();

    expect(screen.queryByTestId("user-mapping-card")).not.toBeInTheDocument();
  });
});

describe("the cache after an import", () => {
  it("marks every cached query stale, since every table was replaced", async () => {
    const user = userEvent.setup();
    const { client } = await renderPage();
    client.setQueryData(["/api/v1/admin/trails"], []);
    await user.upload(archiveBox(), archive());
    await user.type(confirmBox(), HOST);

    await user.click(importButton());

    await waitFor(() => expect(client.getQueryState(["/api/v1/admin/trails"])?.isInvalidated).toBe(true));
  });
});
