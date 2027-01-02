// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { sharedHike } from "@/test/fixtures/hike";
import { track } from "@/services/analytics";
import { getFriends } from "@/api/friends";
import { getSharedHikes, removeSharedHike, reshareHike } from "@/api/shared-hikes";
import { ApiError } from "@/api/core/api-error";
import { snackbarAtom } from "@/atoms/snackbar-atoms";
import SharedHikeDetailsScreen from "@/components/shared-hike/shared-hike-details-screen";
import { SharedHike } from "@/data/types";
import { settle } from "@/test/flush";
import { defined } from "@/test/defined";
import { deferred } from "@/test/deferred";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent, waitFor } from "@testing-library/react-native";

const user = userEvent.setup();

const mockGetSharedHikes = jest.mocked(getSharedHikes);
const mockRemove = jest.mocked(removeSharedHike);
const mockReshare = jest.mocked(reshareHike);
const mockNavigate = jest.fn();
const mockBack = jest.fn();
const mockGetFriends = jest.mocked(getFriends);
let mockIdentifier = "hike-1";
let mockIsAuthenticated = true;
jest.mock("@/api/shared-hikes");

jest.mock("@/api/hikes", () => ({}));

jest.mock("@/api/friends");

const mockTrack = jest.mocked(track);
jest.mock("@/services/analytics");

const mockCreateReport = jest.fn();
jest.mock("@/api/content-reports", () => ({
  getReportReasons: () => Promise.resolve(["Offensive", "Spam"]),
  createContentReport: (...args: unknown[]) => mockCreateReport(...args),
}));

jest.mock("expo-router", () => ({
  useRouter: () => ({ navigate: mockNavigate, back: mockBack }),
  useLocalSearchParams: () => ({ identifier: mockIdentifier }),
  router: { navigate: (...args: unknown[]) => mockNavigate(...args), back: mockBack },
}));

const mockWalkCard = jest.fn();
jest.mock("@/components/trail/walk/trail-walk-card", () => ({
  __esModule: true,
  default: (props: unknown) => {
    mockWalkCard(props);
    return null;
  },
}));

jest.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ isAuthenticated: mockIsAuthenticated, logout: jest.fn() }),
}));

jest.mock("@/atoms/user-atoms", () => {
  const { atom } = jest.requireActual("jotai");
  return { stigviddUserAtom: atom({ data: { identifier: "me", nickName: "jag" } }) };
});

let mockWriteBlocked: "banned" | null = null;
jest.mock("@/hooks/auth/useCanWrite", () => ({
  useCanWrite: () => ({ canWrite: mockWriteBlocked === null, reason: mockWriteBlocked }),
}));

async function show(overrides: Partial<SharedHike> = {}) {
  mockGetSharedHikes.mockResolvedValue([
    sharedHike({ hikeIdentifier: "other", hikeName: "Annan runda" }),
    sharedHike(overrides),
  ]);
  const rendered = await renderWithProviders(<SharedHikeDetailsScreen />);
  const loaded = () => screen.queryByTestId("shared-hike-delete") ?? screen.queryByText("Hittades inte");
  await waitFor(() => expect(loaded()).toBeOnTheScreen());
  return rendered;
}

async function reshareWith(...nickNames: string[]) {
  await user.press(screen.getByRole("button", { name: "Dela vidare" }));
  // keep-comment: opening the modal enables its friends query, so the list lands a tick or two after the press
  await screen.findByText(defined(nickNames.at(-1), "a nick name"));
  for (const nickName of nickNames) await user.press(screen.getByText(nickName));
  await user.press(screen.getByText(nickNames.length === 1 ? "Dela med 1 vän" : `Dela med ${nickNames.length} vänner`));
}

afterEach(() => {
  jest.useRealTimers();
});

async function confirmDelete() {
  await user.press(screen.getByRole("button", { name: "Ta bort promenaden" }));
  await user.press(screen.getByText("Ta bort"));
}

beforeEach(() => {
  mockIdentifier = "hike-1";
  mockIsAuthenticated = true;
  mockWriteBlocked = null;
  mockRemove.mockResolvedValue({ success: true });
  mockReshare.mockResolvedValue({ success: true });
  mockGetFriends.mockResolvedValue([{ identifier: "f1", nickName: "cissi" }]);
});

it("shows who shared the walk, when, and its figures", async () => {
  await show();

  expect(screen.getByText("Kvällspromenad")).toBeOnTheScreen();
  expect(screen.queryByText("Annan runda")).not.toBeOnTheScreen();
  expect(screen.getByText("Delad av")).toBeOnTheScreen();
  expect(screen.getByText("bertil")).toBeOnTheScreen();
  expect(screen.getByText(/2026-05-04/)).toBeOnTheScreen();
  expect(screen.getByText("4.2 km")).toBeOnTheScreen();
  expect(screen.getByText("01:30:00")).toBeOnTheScreen();
});

it("names a sharer who deleted their account as a deleted user", async () => {
  await show({ sharedByName: null, sharedByIdentifier: null });

  expect(screen.getByText("Borttagen användare")).toBeOnTheScreen();
});

it("says the walk is gone when it is no longer shared", async () => {
  mockIdentifier = "unshared";
  await show();

  expect(screen.getByText("Hittades inte")).toBeOnTheScreen();
});

it("asks for a sign-in instead of crashing once signed out", async () => {
  mockIsAuthenticated = false;
  await renderWithProviders(<SharedHikeDetailsScreen />);

  await expect(screen.findByText("Inte inloggad")).resolves.toBeOnTheScreen();
  expect(mockGetSharedHikes).not.toHaveBeenCalled();
});

it("can be walked, as a shared hike", async () => {
  await show();

  expect(mockWalkCard).toHaveBeenLastCalledWith({
    trail: { identifier: "hike-1", name: "Kvällspromenad", isSharedHike: true },
    stack: "profile",
  });
});

it("opens the follow screen in the profile stack with the route already seeded", async () => {
  const { queryClient } = await show();
  // Read as the screen opens: at gcTime 0 an entry with no observer is collected next tick. keep-comment: explains a non-obvious timing
  let seeded: unknown;
  mockNavigate.mockImplementationOnce(() => {
    seeded = queryClient.getQueryData(["hike-route", "hike-1"]);
  });

  await user.press(await screen.findByLabelText("Visa kartvy"));

  expect(seeded).toBe(sharedHike().coordinates);
  expect(mockNavigate).toHaveBeenCalledWith({
    pathname: "/(tabs)/(profile-stack)/hike-follow/[identifier]",
    params: { identifier: "hike-1", name: "Kvällspromenad", shared: "1" },
  });
});

it("explains the ban instead of opening the reshare list", async () => {
  mockWriteBlocked = "banned";
  await show();

  await user.press(screen.getByRole("button", { name: "Dela vidare" }));

  expect(screen.getByText("Du har blivit avstängd")).toBeOnTheScreen();
  expect(screen.queryByText("Dela med en vän")).not.toBeOnTheScreen();
  expect(mockGetFriends).not.toHaveBeenCalled();
});

it("removes the walk only once confirmed, then leaves the screen", async () => {
  const { store } = await show();

  await user.press(screen.getByRole("button", { name: "Ta bort promenaden" }));
  expect(mockRemove).not.toHaveBeenCalled();
  await confirmDelete();
  await waitFor(() => expect(store.get(snackbarAtom)).toMatchObject({ visible: true, type: "success" }));

  expect(mockRemove).toHaveBeenCalledWith("hike-1");
  expect(mockBack).toHaveBeenCalledTimes(1);
});

it("sends one removal however often the question is asked and confirmed", async () => {
  const removal = deferred<{ success: boolean }>();
  mockRemove.mockReturnValue(removal.promise);
  await show();
  // keep-comment: real time can fade the dialog out before the second press
  jest.useFakeTimers();
  await confirmDelete();

  await user.press(screen.getByTestId("alert-dialog-confirm"));
  await waitFor(() => expect(screen.queryByTestId("alert-dialog-confirm")).not.toBeOnTheScreen());
  await user.press(screen.getByTestId("shared-hike-delete"));
  expect(screen.queryByTestId("alert-dialog-confirm")).not.toBeOnTheScreen();
  expect(mockRemove).toHaveBeenCalledTimes(1);

  removal.resolve({ success: true });
  await settle();
  expect(mockBack).toHaveBeenCalledTimes(1);
});

it("refetches the list once a walk is removed, and keeps drawing that walk while the screen pops", async () => {
  const { queryClient } = await show();
  const listed = () => queryClient.getQueryData<SharedHike[]>(["shared-hikes", "me"]);

  mockGetSharedHikes.mockResolvedValue([sharedHike({ hikeIdentifier: "other", hikeName: "Annan runda" })]);
  await confirmDelete();
  await waitFor(() => expect(listed()).toHaveLength(1));
  await settle();

  expect(screen.getByText("Kvällspromenad")).toBeOnTheScreen();
  expect(screen.queryByText("Hittades inte")).not.toBeOnTheScreen();
});

it.each([
  ["succeeded", undefined],
  ["failed", new ApiError("boom", 500)],
])("closes the reshare list once the share has %s", async (_outcome, error) => {
  mockGetFriends.mockResolvedValue([{ identifier: "f1", nickName: "cissi" }]);
  if (error) mockReshare.mockRejectedValue(error);
  await show();

  await reshareWith("cissi");
  await waitFor(() => expect(screen.queryByText("cissi")).not.toBeOnTheScreen());
  expect(mockReshare).toHaveBeenCalledTimes(1);
});

it("stays on the walk when removing it fails", async () => {
  mockRemove.mockRejectedValue(new Error("boom"));
  const { store } = await show();

  await confirmDelete();
  await waitFor(() => expect(store.get(snackbarAtom)).toMatchObject({ visible: true, type: "error" }));

  expect(mockBack).not.toHaveBeenCalled();
});

it("hides resharing when the owner disallowed it, and says why", async () => {
  await show({ allowResharing: false });

  expect(screen.queryByTestId("shared-hike-share")).not.toBeOnTheScreen();
  expect(screen.getByTestId("shared-hike-delete")).toBeOnTheScreen();
  expect(screen.getByText("Ägaren tillåter inte att promenaden delas vidare.")).toBeOnTheScreen();
});

it("reshares with every friend ticked in one request and stays on the walk", async () => {
  mockGetFriends.mockResolvedValue([
    { identifier: "f1", nickName: "cissi" },
    { identifier: "f2", nickName: "dora" },
  ]);
  const { store } = await show();

  await reshareWith("cissi", "dora");

  expect(mockReshare).toHaveBeenCalledTimes(1);
  expect(mockReshare).toHaveBeenCalledWith({ hikeIdentifier: "hike-1", reShareToNames: ["cissi", "dora"] });
  expect(store.get(snackbarAtom)).toMatchObject({ visible: true, type: "success" });
  expect(mockBack).not.toHaveBeenCalled();
  expect(mockTrack).toHaveBeenCalledWith("hike.shared", {
    kind: "reshare",
    outcome: "success",
    recipientCount: 2,
    allowResharing: false,
  });
});

it.each([
  [404, "Någon du valde är inte längre din vän. Välj igen.", "recipient_unavailable"],
  [403, "Ägaren har inte tillåtit att den här promenaden delas vidare.", "not_allowed"],
  [400, "Något gick fel försök igen senare.", "error"],
  [500, "Något gick fel försök igen senare.", "error"],
])("explains a %s from the reshare", async (status, message, outcome) => {
  mockReshare.mockRejectedValue(new ApiError("nope", status));
  const { store } = await show();

  await reshareWith("cissi");

  expect(store.get(snackbarAtom)).toMatchObject({ visible: true, type: "error", message });
  expect(mockTrack).toHaveBeenCalledWith("hike.shared", expect.objectContaining({ kind: "reshare", outcome }));
});

it.each([
  [404, 2],
  [500, 1],
])("refetches the friend list only when a picked friend is gone (%s)", async (status, fetches) => {
  mockReshare.mockRejectedValue(new ApiError("nope", status));
  await show();

  await reshareWith("cissi");
  await settle();

  expect(mockGetFriends).toHaveBeenCalledTimes(fetches);
});

it("offers removal as a quiet text button in the error colour, under the reshare button", async () => {
  const { theme } = await show();

  expect(screen.getByText("Dela vidare")).toBeOnTheScreen();
  expect(screen.getByText("Ta bort promenaden")).toHaveStyle({ color: theme.colors.error });
  expect(screen.getByTestId("shared-hike-delete-container")).not.toHaveStyle({ borderWidth: 1 });
});

describe("images", () => {
  const photo = (n: number) => ({ identifier: `img-${n}`, imageUrl: `https://media.stigvidd.se/hikes/${n}.jpg` });

  it("shows nothing where the owner's images would be when there are none", async () => {
    await show();

    expect(screen.queryByTestId("image-strip-empty")).not.toBeOnTheScreen();
    expect(screen.queryByTestId("image-strip")).not.toBeOnTheScreen();
  });

  it("shows the owner's images without any way to add to or remove them", async () => {
    await show({ images: [photo(1), photo(2)] });

    expect(screen.getAllByTestId("image-strip-thumb")).toHaveLength(2);
    expect(screen.queryByTestId("image-strip-add")).not.toBeOnTheScreen();
    expect(screen.queryByTestId("image-strip-remove")).not.toBeOnTheScreen();
  });

  it("opens the viewer on the tapped image", async () => {
    await show({ images: [photo(1), photo(2)] });

    await user.press(screen.getByRole("imagebutton", { name: "Visa bild 2 av 2" }));

    expect(screen.getByTestId("image-viewer-list").props.initialScrollIndex).toBe(1);
  });

  it("reports the image on screen as a hike image, then refetches the walk", async () => {
    mockCreateReport.mockResolvedValue({ identifier: "report-1" });
    await show({ images: [photo(1), photo(2)] });

    await user.press(screen.getByRole("imagebutton", { name: "Visa bild 2 av 2" }));
    await user.press(screen.getByRole("button", { name: "Anmäl innehåll" }));
    await screen.findByTestId("report-submit");
    const fetchesBefore = mockGetSharedHikes.mock.calls.length;
    await user.press(screen.getByRole("button", { name: "Skicka" }));
    await waitFor(() => expect(mockGetSharedHikes.mock.calls.length > fetchesBefore ? true : null).toBeTruthy());
    await waitFor(() => expect(mockTrack).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByTestId("image-viewer-list")).not.toBeOnTheScreen());

    expect(mockCreateReport).toHaveBeenCalledWith(
      expect.objectContaining({ contentType: "HikeImage", contentIdentifier: "img-2" }),
    );
    expect(screen.queryByTestId("image-viewer-list")).not.toBeOnTheScreen();
    expect(mockTrack).toHaveBeenCalledWith("hike.image_reported", {});
  });

  it("leaves a dialog opened since alone when a closed report is sent", async () => {
    let send: (report: { identifier: string }) => void = () => {};
    mockCreateReport.mockReturnValue(new Promise<{ identifier: string }>((resolve) => (send = resolve)));
    await show({ images: [photo(1)] });

    await user.press(defined(screen.getAllByTestId("image-strip-thumb")[0], "first thumb"));
    await settle();
    await user.press(screen.getByTestId("image-viewer-report"));
    await screen.findByTestId("report-submit");
    await user.press(screen.getByTestId("report-submit"));
    await waitFor(() => expect(mockCreateReport).toHaveBeenCalled());
    await user.press(screen.getByLabelText("Stäng"));
    expect(screen.queryByTestId("report-submit")).not.toBeOnTheScreen();
    await user.press(screen.getByTestId("shared-hike-delete"));

    send({ identifier: "report-1" });
    await waitFor(() => expect(mockTrack).toHaveBeenCalled());
    await settle();
    await user.press(screen.getByTestId("alert-dialog-confirm"));
    await settle();

    expect(mockRemove).toHaveBeenCalledTimes(1);
  });

  it("explains the ban instead of opening the report form", async () => {
    mockWriteBlocked = "banned";
    await show({ images: [photo(1)] });

    await user.press(screen.getByRole("imagebutton", { name: "Visa bild 1 av 1" }));
    await user.press(screen.getByRole("button", { name: "Anmäl innehåll" }));

    expect(screen.getByText("Du har blivit avstängd")).toBeOnTheScreen();
    expect(screen.queryByTestId("report-submit")).not.toBeOnTheScreen();
  });
});
