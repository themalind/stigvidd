// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { api } from "@/testing/fake-mutator";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { defined } from "@/testing/defined";
import { libraryPage, mediaItem } from "@/testing/fixtures/media";

vi.mock("@/api/mutator", () => import("@/testing/fake-mutator"));

import { getMediaForOwner } from "./media";

const MEDIA = "/api/v1/admin/media";
const pageOf = (identifiers: string[], hasMore: boolean) =>
  libraryPage(
    identifiers.map((identifier) => mediaItem({ identifier })),
    { hasMore },
  );

beforeEach(() => {
  api.reset();
});

describe("getMediaForOwner", () => {
  it("asks for one owner rather than walking the whole library", async () => {
    api.on("GET", MEDIA, () => pageOf(["a"], false));

    await getMediaForOwner("trail-1");

    expect(api.calls).toHaveLength(1);
    const query = new URL(defined(api.calls[0], "a request").url, "http://x").searchParams;
    expect(query.get("OwnerIdentifier")).toBe("trail-1");
    expect(query.get("Page")).toBe("1");
  });

  it("keeps going past the first page, which caps at 200", async () => {
    let call = 0;
    api.on("GET", MEDIA, () => (++call === 1 ? pageOf(["a", "b"], true) : pageOf(["c"], false)));

    const media = await getMediaForOwner("trail-1");

    expect(media.map((m) => m.identifier)).toEqual(["a", "b", "c"]);
    expect(new URL(defined(api.calls[1], "a second request").url, "http://x").searchParams.get("Page")).toBe("2");
  });

  it("stops at a ceiling rather than spinning on a server that always says there is more", async () => {
    api.on("GET", MEDIA, () => pageOf(["a"], true));

    const media = await getMediaForOwner("trail-1");

    expect(api.calls).toHaveLength(20);
    expect(media).toHaveLength(20);
  });
});
