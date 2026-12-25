// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { WalkedTrail } from "@/data/types";
import { useOpenWalkedTrail } from "@/hooks/hike/useOpenWalkedTrail";
import { logger } from "@/services/logger";
import { openRouteBeneath } from "@/services/open-route-beneath";
import { renderHook } from "@testing-library/react-native";

const mockOpenRouteBeneath = jest.mocked(openRouteBeneath);
const mockLogError = jest.mocked(logger.error);

jest.mock("@/services/logger");

jest.mock("@/services/open-route-beneath");

jest.mock("expo-router", () => ({
  usePathname: () => "/",
  useNavigationContainerRef: () => ({ getRootState: () => undefined }),
}));

const RYA: WalkedTrail = { identifier: "rya", name: "Rya åsar", stack: "map" };

it("logs a walked trail that cannot be opened, and does not reject", async () => {
  mockOpenRouteBeneath.mockRejectedValue(new Error("no navigator"));
  const { result } = await renderHook(() => useOpenWalkedTrail());

  await expect(result.current(RYA)).resolves.toBeUndefined();

  expect(mockLogError).toHaveBeenCalledWith("Opening the walked trail failed", { errorMessage: "Error: no navigator" });
});
