// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { toast } from "sonner";
import { api } from "@/testing/fake-mutator";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { TrailResponse, UpdateTrailRequest } from "@/api/generated/model";
import { ApiError } from "@/api/mutator";
import { defined } from "@/testing/defined";
import { trailDetail } from "@/testing/fixtures/trails";
import { renderWithProviders } from "@/testing/render";

vi.mock("@/api/mutator", () => import("@/testing/fake-mutator"));

vi.mock("sonner", () => import("@/testing/fake-sonner"));

import TrailEditor from "./trail-editor";

const TRAIL = "/api/v1/admin/trails/trail-1";
const short = { identifier: "trail-1" };
const full = trailDetail();

const render = (ui: React.ReactElement) => renderWithProviders(ui);
const puts = () => api.calls.filter((call) => call.method === "PUT");
const sent = () => defined(puts()[0], "a PUT").body as UpdateTrailRequest;

const open = () => {
  const user = userEvent.setup();
  return user.click(screen.getByRole("button"));
};
const saveButton = () => screen.getByRole("button", { name: /Save changes/ });

beforeEach(() => {
  api.reset();
  api.on("GET", TRAIL, () => full);
  api.on("PUT", TRAIL, () => full);
});

describe("TrailEditor", () => {
  it("offers no way in for a row that is not selected", () => {
    render(<TrailEditor data={short} selected={false} />);

    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("fetches the whole trail when the panel opens", async () => {
    render(<TrailEditor data={short} selected />);

    await open();

    await waitFor(() => expect(api.calls.filter((call) => call.path === TRAIL)).toHaveLength(1));
  });

  it("fills the form from the trail rather than from the row", async () => {
    render(<TrailEditor data={short} selected />);
    await open();

    expect(await screen.findByDisplayValue("A very long walk")).toBeVisible();
    expect(screen.getByDisplayValue("Bus 100")).toBeVisible();
    expect(screen.getByDisplayValue("Borås stad")).toBeVisible();
  });

  it("sends the whole trail back, edits and untouched fields alike", async () => {
    const user = userEvent.setup();
    render(<TrailEditor data={short} selected />);
    await open();

    const name = await screen.findByDisplayValue("Knalleleden");
    await user.clear(name);
    await user.type(name, "Knalleleden norr");
    await user.click(saveButton());

    await waitFor(() => expect(puts()).toHaveLength(1));
    expect(sent()).toMatchObject({
      name: "Knalleleden norr",
      trailLength: 42,
      fullDescription: "A very long walk",
      tags: '["forest"]',
      visitorInformation: expect.objectContaining({ parking: "By the church" }),
    });
  });

  /**
   * The panel's own description says the changes are permanent and cannot be undone. The
   * form starts empty, so a failed load used to leave a live Save button over a blank
   * form: one click and the trail lost its name, description, tags, city and length.
   */
  describe("when the trail could not be loaded", () => {
    beforeEach(() => {
      api.on("GET", TRAIL, () => {
        throw new ApiError("Not found", 404);
      });
    });

    it("says so instead of showing an empty form", async () => {
      render(<TrailEditor data={short} selected />);
      await open();

      expect(await screen.findByText(/could not be loaded/)).toBeVisible();
      expect(screen.queryByDisplayValue("Knalleleden")).not.toBeInTheDocument();
    });

    it("will not save the empty form over the trail", async () => {
      const user = userEvent.setup();
      render(<TrailEditor data={short} selected />);
      await open();

      await waitFor(() => expect(saveButton()).toBeDisabled());

      await user.click(saveButton());

      expect(puts()).toHaveLength(0);
    });
  });

  it("keeps Save out of reach while the trail is still on its way", async () => {
    let arrive: (trail: TrailResponse) => void = () => {};
    api.on(
      "GET",
      TRAIL,
      () =>
        new Promise<TrailResponse>((resolve) => {
          arrive = resolve;
        }),
    );

    render(<TrailEditor data={short} selected />);
    await open();

    expect(await screen.findByText("Loading...")).toBeVisible();
    expect(saveButton()).toBeDisabled();

    arrive(full);

    await waitFor(() => expect(saveButton()).toBeEnabled());
  });

  it("reports a save that failed rather than a save that did not happen", async () => {
    const user = userEvent.setup();
    api.on("PUT", TRAIL, () => {
      throw new ApiError("Conflict", 409);
    });

    render(<TrailEditor data={short} selected />);
    await open();
    await screen.findByDisplayValue("Knalleleden");
    await user.click(saveButton());

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Failed to update trail."));
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("lets go of the button again after a save that failed", async () => {
    const user = userEvent.setup();
    api.on("PUT", TRAIL, () => {
      throw new ApiError("Conflict", 409);
    });

    render(<TrailEditor data={short} selected />);
    await open();
    await screen.findByDisplayValue("Knalleleden");
    await user.click(saveButton());

    await waitFor(() => expect(saveButton()).toBeEnabled());
  });

  it("reads a length typed into the number box as a number", async () => {
    const user = userEvent.setup();
    render(<TrailEditor data={short} selected />);
    await open();

    const length = await screen.findByDisplayValue("42");
    await user.clear(length);
    await user.type(length, "12.5");
    await user.click(saveButton());

    await waitFor(() => expect(puts()).toHaveLength(1));
    expect(sent().trailLength).toBe(12.5);
  });

  // The visitor block is nested, and each field spreads the block it sits in. Writing one
  // must not drop the six beside it.
  it("keeps the rest of the visitor block when one of its fields is edited", async () => {
    const user = userEvent.setup();
    render(<TrailEditor data={short} selected />);
    await open();

    const parking = await screen.findByDisplayValue("By the church");
    await user.clear(parking);
    await user.type(parking, "By the lake");
    await user.click(saveButton());

    await waitFor(() => expect(puts()).toHaveLength(1));
    expect(sent().visitorInformation).toEqual({
      gettingThere: "Bus 100",
      publicTransport: "Yes",
      parking: "By the lake",
      illumination: true,
      illuminationText: "First 3 km",
      maintainedBy: "Borås stad",
      winterMaintenance: false,
    });
  });

  it("names every field by its label", async () => {
    render(<TrailEditor data={short} selected />);
    await open();
    await screen.findByDisplayValue("Knalleleden");

    expect(screen.getByLabelText("Name")).toHaveValue("Knalleleden");
    expect(screen.getByLabelText("Parking")).toHaveValue("By the church");
    expect(screen.getByLabelText("Maintained By")).toHaveValue("Borås stad");
  });

  it("ticks a box when its label is clicked", async () => {
    const user = userEvent.setup();
    render(<TrailEditor data={short} selected />);
    await open();
    await screen.findByDisplayValue("Knalleleden");

    await user.click(screen.getByText("Winter Maintenance"));
    await user.click(saveButton());

    await waitFor(() => expect(puts()).toHaveLength(1));
    expect(sent().visitorInformation?.winterMaintenance).toBe(true);
  });

  it("fills a missing visitor block rather than sending nothing for it", async () => {
    const user = userEvent.setup();
    api.on("GET", TRAIL, () => ({ ...full, visitorInformation: null }));

    render(<TrailEditor data={short} selected />);
    await open();
    await screen.findByDisplayValue("Knalleleden");
    await user.click(saveButton());

    await waitFor(() => expect(puts()).toHaveLength(1));
    expect(sent().visitorInformation).toEqual({
      gettingThere: "",
      publicTransport: "",
      parking: "",
      illumination: false,
      illuminationText: "",
      maintainedBy: "",
      winterMaintenance: false,
    });
  });

  // The API rejects the whole request when one field is too long, so the field
  // has to stop the operator rather than the save.
  it("stops a field at the limit the API enforces", async () => {
    const user = userEvent.setup();
    render(<TrailEditor data={short} selected />);
    await open();

    const symbol = await screen.findByDisplayValue("symbol.png");
    await user.clear(symbol);
    await user.type(symbol, "s".repeat(45));

    expect(symbol).toHaveValue("s".repeat(40));
    expect(screen.getByText("40/40")).toBeInTheDocument();

    await user.click(saveButton());

    await waitFor(() => expect(puts()).toHaveLength(1));
    expect(sent().trailSymbol).toHaveLength(40);
  });

  it("sends the existing links back with their identifiers", async () => {
    const user = userEvent.setup();
    render(<TrailEditor data={short} selected />);
    await open();
    await screen.findByDisplayValue("Borås Stad");
    await user.click(saveButton());

    await waitFor(() => expect(puts()).toHaveLength(1));
    expect(sent().links).toEqual([{ identifier: "link-1", title: "Borås Stad", link: "https://www.boras.se" }]);
  });

  it("adds a new link without an identifier", async () => {
    const user = userEvent.setup();
    render(<TrailEditor data={short} selected />);
    await open();
    await screen.findByDisplayValue("Borås Stad");

    await user.click(screen.getByRole("button", { name: /Add link/ }));
    await user.type(screen.getByLabelText("Link 2 title"), "Karta");
    await user.type(screen.getByLabelText("Link 2 address"), "https://example.com/karta");
    await user.click(saveButton());

    await waitFor(() => expect(puts()).toHaveLength(1));
    expect(sent().links).toEqual([
      { identifier: "link-1", title: "Borås Stad", link: "https://www.boras.se" },
      { title: "Karta", link: "https://example.com/karta" },
    ]);
  });

  it("drops a removed link from what it sends", async () => {
    const user = userEvent.setup();
    render(<TrailEditor data={short} selected />);
    await open();
    await screen.findByDisplayValue("Borås Stad");

    await user.click(screen.getByRole("button", { name: "Remove link 1" }));
    await user.click(saveButton());

    await waitFor(() => expect(puts()).toHaveLength(1));
    expect(sent().links).toEqual([]);
  });

  it("will not save a link the API would reject", async () => {
    const user = userEvent.setup();
    render(<TrailEditor data={short} selected />);
    await open();
    await screen.findByDisplayValue("Borås Stad");

    await user.click(screen.getByRole("button", { name: /Add link/ }));
    await user.type(screen.getByLabelText("Link 2 title"), "Karta");
    await user.type(screen.getByLabelText("Link 2 address"), "www.example.com");

    expect(screen.getByText(/starting with https:\/\//)).toBeVisible();
    expect(saveButton()).toBeDisabled();
  });

  // A tag is only committed to the form when the field is left, so saving
  // straight after typing one used to send the trail back without it.
  it("saves a tag that was typed but never entered", async () => {
    const user = userEvent.setup();
    render(<TrailEditor data={short} selected />);
    await open();
    await screen.findByDisplayValue("Knalleleden");

    await user.type(screen.getByPlaceholderText("Add tag and press Enter"), "moss");
    await user.click(saveButton());

    await waitFor(() => expect(puts()).toHaveLength(1));
    expect(sent().tags).toBe('["forest","moss"]');
  });
  it("can try again after a failed load, and then edit", async () => {
    const user = userEvent.setup();
    api.on("GET", TRAIL, () => {
      throw new ApiError("Not found", 404);
    });
    render(<TrailEditor data={short} selected />);
    await open();
    await screen.findByText(/could not be loaded/);

    api.on("GET", TRAIL, () => full);
    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByDisplayValue("Knalleleden")).toBeVisible();
    expect(saveButton()).toBeEnabled();
  });

  it("refetches the trail after a save, since the save reply carries no images", async () => {
    const user = userEvent.setup();
    const image = { identifier: "img-1", imageUrl: "https://media.test/img-1.jpg" };
    let stored = trailDetail({ trailImagesResponse: [image] });
    api.on("GET", TRAIL, () => stored);
    api.on("PUT", TRAIL, (request) => {
      stored = { ...stored, ...(request as object) };
      return { ...stored, trailImagesResponse: null };
    });
    const { client } = render(<TrailEditor data={short} selected />);
    client.setQueryData(["/api/v1/admin/trails"], []);
    await open();

    const name = await screen.findByDisplayValue("Knalleleden");
    await user.clear(name);
    await user.type(name, "Knalleleden norr");
    await user.click(saveButton());

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Trail updated successfully."));
    expect(client.getQueryState(["/api/v1/admin/trails"])?.isInvalidated).toBe(true);
    await waitFor(() => expect(client.getQueryData<TrailResponse>([TRAIL])?.name).toBe("Knalleleden norr"));
    expect(client.getQueryData<TrailResponse>([TRAIL])?.trailImagesResponse).toEqual([image]);
  });

  it("fills the form from the server, not from an older cached copy", async () => {
    const { client } = render(<TrailEditor data={short} selected />);
    client.setQueryData([TRAIL], trailDetail({ name: "Gammalt namn" }));

    await open();

    expect(await screen.findByDisplayValue("Knalleleden")).toBeVisible();
    expect(screen.queryByDisplayValue("Gammalt namn")).not.toBeInTheDocument();
  });
});
