// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { WalkedTrail } from "@/data/types";
import { isWalkedTrailFollow, stackOfSegments, walkedTrailRoutes } from "@/utils/trail/trail-routes";

const RYA: WalkedTrail = { identifier: "rya åsar", name: "Rya åsar", stack: "home" };

describe("stackOfSegments", () => {
  it.each([
    [["(tabs)", "(home)", "follow", "[identifier]"], "home"],
    [["(tabs)", "(map)"], "map"],
    [["(tabs)", "trails", "trail", "[identifier]"], "trails"],
    [["(tabs)", "(profile-stack)", "user"], "profile"],
    [["(tabs)", "events"], "events"],
  ])("reads %j as the %s stack", (segments, stack) => {
    expect(stackOfSegments(segments)).toBe(stack);
  });

  it("knows no stack outside the tabs", () => {
    expect(stackOfSegments(["login"])).toBeUndefined();
    expect(stackOfSegments(["(tabs)", "settings"])).toBeUndefined();
  });
});

describe("walkedTrailRoutes", () => {
  it("opens the follow screen and trail page of the stack the walk began in, the identifier encoded", () => {
    expect(walkedTrailRoutes(RYA)).toEqual({
      follow: "/(tabs)/(home)/follow/rya%20%C3%A5sar",
      trail: "/(tabs)/(home)/trail/rya%20%C3%A5sar",
    });
    expect(walkedTrailRoutes({ ...RYA, stack: "trails" }).follow).toBe("/(tabs)/trails/follow/rya%20%C3%A5sar");
  });
});

describe("isWalkedTrailFollow", () => {
  const FOLLOW = "/follow/rya åsar";

  it("is the walked trail's follow screen in its own stack", () => {
    expect(isWalkedTrailFollow(RYA, FOLLOW, ["(tabs)", "(home)", "follow", "[identifier]"])).toBe(true);
  });

  it("is not the same path in another stack", () => {
    expect(isWalkedTrailFollow(RYA, FOLLOW, ["(tabs)", "(map)", "follow", "[identifier]"])).toBe(false);
  });

  it("is not another trail's follow screen, nor the trail page", () => {
    expect(isWalkedTrailFollow(RYA, "/follow/toarp", ["(tabs)", "(home)", "follow", "[identifier]"])).toBe(false);
    expect(isWalkedTrailFollow(RYA, "/trail/rya åsar", ["(tabs)", "(home)", "trail", "[identifier]"])).toBe(false);
  });
});
