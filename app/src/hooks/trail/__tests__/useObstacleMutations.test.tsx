// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { snackbarAtom } from "@/atoms/snackbar-atoms";
import { useObstacleMutations } from "@/hooks/trail/useObstacleMutations";
import { defined } from "@/test/defined";
import { settle } from "@/test/flush";
import { renderWithProviders } from "@/test/render";
import { act } from "@testing-library/react-native";

const mockVote = jest.fn();
const mockUndoVote = jest.fn();
const mockDelete = jest.fn();

jest.mock("@/api/trail-obstacles", () => ({
  addSolvedVote: (identifier: string) => mockVote(identifier),
  deleteSolvedVote: (identifier: string) => mockUndoVote(identifier),
  deleteTrailObstacle: (identifier: string) => mockDelete(identifier),
}));

type Mutations = ReturnType<typeof useObstacleMutations>;

const THIS_TRAIL = ["obstacles", "trail-1", "me"];
const OTHER_TRAIL = ["obstacles", "trail-2", "me"];

async function run(name: keyof Mutations) {
  let hook: Mutations | undefined;
  function Probe() {
    hook = useObstacleMutations("trail-1");
    return null;
  }

  const { queryClient, store } = await renderWithProviders(<Probe />);
  for (const key of [THIS_TRAIL, OTHER_TRAIL]) {
    // keep-comment: no observer reads the seeded lists, and the test client's gcTime is 0
    queryClient.setQueryDefaults(key, { gcTime: Infinity });
    queryClient.setQueryData(key, []);
  }

  await act(() => defined(hook, "hook")[name].mutate("obstacle-1"));
  await settle();

  return { store, isStale: (key: string[]) => queryClient.getQueryState(key)?.isInvalidated };
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe.each([
  ["voteMutation", mockVote],
  ["undoVoteMutation", mockUndoVote],
  ["deleteMutation", mockDelete],
] as const)("%s", (name, request) => {
  it("sends the obstacle and refreshes only its trail's list", async () => {
    request.mockResolvedValue({ success: true });

    const { store, isStale } = await run(name);

    expect(request).toHaveBeenCalledWith("obstacle-1");
    expect(isStale(THIS_TRAIL)).toBe(true);
    expect(isStale(OTHER_TRAIL)).toBe(false);
    expect(store.get(snackbarAtom)).toMatchObject({ visible: false });
  });

  it("says that it failed, and refreshes the list in case the obstacle is gone", async () => {
    request.mockRejectedValue(new Error("boom"));

    const { store, isStale } = await run(name);

    expect(store.get(snackbarAtom)).toMatchObject({ visible: true, type: "error" });
    expect(isStale(THIS_TRAIL)).toBe(true);
  });
});
