// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { ApiError } from "@/api/core/api-error";
import { snackbarAtom } from "@/atoms/snackbar-atoms";
import HikeDetailsScreen, { HikeFollowRoute } from "@/components/hike/hike-details-screen";
import { MAX_PENDING_SUBMISSIONS, SURFACE_BORDER_RADIUS } from "@/constants/constants";
import { AppDefaultTheme } from "@/constants/theme";
import { Hike } from "@/data/types";
import { flushUntil, flushUntilGone, settle } from "@/test/flush";
import { formatDate } from "@/utils/format/format-date";
import { defined } from "@/test/defined";
import { renderWithProviders } from "@/test/render";
import { fireEvent, screen } from "@testing-library/react-native";
import { View } from "react-native";

const mockGetHikes = jest.fn();
const mockDeleteHike = jest.fn();
const mockUpdateHike = jest.fn();
const mockShareHike = jest.fn();
const mockUploadImage = jest.fn();
const mockDeleteImage = jest.fn();
const mockPickImages = jest.fn();
const mockNavigate = jest.fn();
const mockBack = jest.fn();
let mockIdentifier = "hike-1";
let mockShareWith: string | undefined;
let mockIsAuthenticated = true;
let clock = 2_000_000;

jest.mock("@/api/hikes", () => ({
  getAllHikesByUserId: (...args: unknown[]) => mockGetHikes(...args),
  deleteHike: (...args: unknown[]) => mockDeleteHike(...args),
  shareHike: (...args: unknown[]) => mockShareHike(...args),
  updateHike: (...args: unknown[]) => mockUpdateHike(...args),
  uploadHikeImage: (...args: unknown[]) => mockUploadImage(...args),
  deleteHikeImage: (...args: unknown[]) => mockDeleteImage(...args),
  hikeRouteQueryKey: (identifier: string) => ["hike-route", identifier],
}));

jest.mock("@/utils/image/pick-images", () => ({ pickImages: (...args: unknown[]) => mockPickImages(...args) }));

const mockGetSubmissions = jest.fn();
const mockCreateSubmission = jest.fn();
jest.mock("@/api/hike-submissions", () => ({
  getMyHikeSubmissions: () => mockGetSubmissions(),
  createHikeSubmission: (...args: unknown[]) => mockCreateSubmission(...args),
}));

const mockGetFriends = jest.fn();
jest.mock("@/api/friends", () => ({ getFriends: () => mockGetFriends() }));

const mockGetOutgoing = jest.fn();
jest.mock("@/api/shared-hikes", () => ({ getOutgoingSharedHikes: () => mockGetOutgoing() }));

const mockTrack = jest.fn();
jest.mock("@/services/analytics", () => ({ track: (...args: unknown[]) => mockTrack(...args) }));

jest.mock("@/hooks/auth/usePopToTopOnSignOut", () => ({ usePopToTopOnSignOut: () => {} }));

jest.mock("expo-router", () => ({
  useRouter: () => ({ navigate: mockNavigate, back: mockBack }),
  useLocalSearchParams: () => ({ identifier: mockIdentifier, shareWith: mockShareWith }),
  router: { navigate: (...args: unknown[]) => mockNavigate(...args), back: mockBack },
}));

jest.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ isAuthenticated: mockIsAuthenticated, logout: jest.fn() }),
}));

jest.mock("@/atoms/user-atoms", () => {
  const { atom } = jest.requireActual("jotai");
  return { stigviddUserAtom: atom({ data: { identifier: "me" } }) };
});

let mockWriteBlocked: "banned" | null = null;
jest.mock("@/hooks/auth/useCanWrite", () => ({
  useCanWrite: () => ({ canWrite: mockWriteBlocked === null, reason: mockWriteBlocked }),
}));

const PROFILE_FOLLOW: HikeFollowRoute = "/(tabs)/(profile-stack)/hike-follow/[identifier]";

function hike(overrides: Partial<Hike> = {}): Hike {
  return {
    identifier: "hike-1",
    name: "Kvällspromenad",
    hikeLength: 4.2,
    duration: 5_400_000,
    createdBy: "me",
    createdAt: "2026-05-04T18:00:00Z",
    coordinates: JSON.stringify([
      { latitude: 57.72, longitude: 12.94 },
      { latitude: 57.73, longitude: 12.95 },
    ]),
    images: [],
    ...overrides,
  };
}

async function show(overrides: Partial<Hike> = {}, hikeFollowRoute: HikeFollowRoute = PROFILE_FOLLOW) {
  mockGetHikes.mockResolvedValue([hike({ identifier: "other", name: "Annan runda" }), hike(overrides)]);
  const rendered = await renderWithProviders(<HikeDetailsScreen hikeFollowRoute={hikeFollowRoute} />);
  await flushUntil(() => screen.queryByTestId("hike-share") ?? screen.queryByText("Hittades inte"));
  return rendered;
}

async function confirmDelete() {
  await fireEvent.press(screen.getByTestId("hike-delete"));
  // The dialog repeats the label of the button that opened it; the confirm is the second. keep-comment: why index 1
  await fireEvent.press(defined(screen.getAllByText("Ta bort")[1], "second Ta bort"));
}

beforeEach(() => {
  jest.clearAllMocks();
  mockIdentifier = "hike-1";
  mockShareWith = undefined;
  mockIsAuthenticated = true;
  mockWriteBlocked = null;
  mockDeleteHike.mockResolvedValue(undefined);
  mockShareHike.mockResolvedValue(undefined);
  mockDeleteImage.mockResolvedValue({ success: true });
  mockGetFriends.mockResolvedValue([]);
  mockGetOutgoing.mockResolvedValue([]);
  mockGetSubmissions.mockResolvedValue([]);
  // keep-comment: guardedNavigate debounces on module state, so the clock only ever moves on, across tests too
  jest.spyOn(Date, "now").mockImplementation(() => (clock += 1000));
});

afterEach(() => {
  jest.restoreAllMocks();
});

it("shows the walk from the list that matches the route's identifier", async () => {
  await show();

  expect(mockGetHikes).toHaveBeenCalledWith("me");
  expect(screen.getByText("Kvällspromenad")).toBeTruthy();
  expect(screen.queryByText("Annan runda")).toBeNull();
  expect(screen.getByText("Skapad")).toBeTruthy();
  expect(screen.getByText("2026-05-04")).toBeTruthy();
  expect(screen.getByText("4.2 km")).toBeTruthy();
  expect(screen.getByText("01:30:00")).toBeTruthy();
});

it("says the walk is gone when the list does not have it", async () => {
  mockIdentifier = "deleted-elsewhere";
  await show();

  expect(screen.getByText("Hittades inte")).toBeTruthy();
  expect(screen.queryByTestId("hike-share")).toBeNull();
});

it("asks for a sign-in instead of crashing once signed out", async () => {
  mockIsAuthenticated = false;
  await show();

  expect(screen.getByText("Inte inloggad")).toBeTruthy();
  expect(mockGetHikes).not.toHaveBeenCalled();
});

it("waits with a spinner while the list is on its way", async () => {
  mockGetHikes.mockReturnValue(new Promise(() => {}));
  await renderWithProviders(<HikeDetailsScreen hikeFollowRoute={PROFILE_FOLLOW} />);

  expect(screen.queryByText("Hittades inte")).toBeNull();
  expect(screen.queryByTestId("hike-share")).toBeNull();
});

it("offers a retry when the list could not be fetched", async () => {
  mockGetHikes.mockRejectedValueOnce(new Error("500"));
  await renderWithProviders(<HikeDetailsScreen hikeFollowRoute={PROFILE_FOLLOW} />);
  await flushUntil(() => screen.queryByText("Försök igen"));

  mockGetHikes.mockResolvedValue([hike()]);
  await fireEvent.press(screen.getByText("Försök igen"));
  await flushUntil(() => screen.queryByTestId("hike-share"));

  expect(screen.getByText("Kvällspromenad")).toBeTruthy();
});

// The three info rows are what a shared walk carries; an empty one is a lone icon and a blank label. keep-comment: the failure the test guards
it("shows an info row only for the fields the walk actually has", async () => {
  await show({ parkingInfo: "Grusplan vid vändplatsen" });

  expect(screen.getByText("Parkering")).toBeTruthy();
  expect(screen.getByText("Grusplan vid vändplatsen")).toBeTruthy();
  expect(screen.queryByText("Hitta hit")).toBeNull();
  expect(screen.queryByText("Beskrivning")).toBeNull();
});

it("shows no info rows at all for a walk without any", async () => {
  await show();

  for (const label of ["Hitta hit", "Parkering", "Beskrivning"]) {
    expect(screen.queryByText(label)).toBeNull();
  }
  expect(screen.getByTestId("hike-delete")).toBeTruthy();
});

it("deletes only after confirming, then leaves the screen", async () => {
  const { store } = await show();

  await fireEvent.press(screen.getByTestId("hike-delete"));
  expect(mockDeleteHike).not.toHaveBeenCalled();
  expect(screen.getByText("Vill du ta bort promenaden?")).toBeTruthy();

  await fireEvent.press(defined(screen.getAllByText("Ta bort")[1], "second Ta bort"));
  await settle();

  expect(mockDeleteHike).toHaveBeenCalledWith("hike-1");
  expect(mockBack).toHaveBeenCalledTimes(1);
  expect(store.get(snackbarAtom)).toMatchObject({ visible: true, type: "success" });
});

it("keeps drawing the deleted walk while the screen pops", async () => {
  const { queryClient } = await show();

  mockGetHikes.mockResolvedValue([hike({ identifier: "other", name: "Annan runda" })]);
  await confirmDelete();
  await flushUntil(() => queryClient.getQueryData<Hike[]>(["hikes", "me"])?.length === 1);
  await flushUntil(() => screen.queryByText("Hittades inte"));
  expect(queryClient.getQueryData(["hikes", "me"])).toHaveLength(1);

  expect(screen.getByText("Kvällspromenad")).toBeTruthy();
  expect(screen.queryByText("Hittades inte")).toBeNull();
});

it("sends one delete however often the question is asked and confirmed", async () => {
  let finish: () => void = () => {};
  mockDeleteHike.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));
  await show();
  await confirmDelete();
  await flushUntil(() => mockDeleteHike.mock.calls.length > 0);
  await settle();

  await fireEvent.press(screen.getByTestId("alert-dialog-confirm"));
  await fireEvent.press(screen.getByTestId("hike-delete"));
  await fireEvent.press(screen.getByTestId("alert-dialog-confirm"));
  await settle();
  expect(mockDeleteHike).toHaveBeenCalledTimes(1);

  finish();
  await settle();
  expect(mockBack).toHaveBeenCalledTimes(1);
});

it("does not go back a second time when the user left before the delete was done", async () => {
  let finish: () => void = () => {};
  mockDeleteHike.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));
  const { unmount, store } = await show();
  await confirmDelete();
  await flushUntil(() => mockDeleteHike.mock.calls.length > 0);

  await unmount();
  finish();
  await settle();

  expect(store.get(snackbarAtom)).toMatchObject({ visible: true, type: "success" });
  expect(mockBack).not.toHaveBeenCalled();
});

it("stays on the walk when the delete fails", async () => {
  mockDeleteHike.mockRejectedValue(new Error("boom"));
  const { store } = await show();

  await confirmDelete();
  await settle();

  expect(mockBack).not.toHaveBeenCalled();
  expect(store.get(snackbarAtom)).toMatchObject({ visible: true, type: "error" });
});

it("keeps the walk when the confirmation is dismissed", async () => {
  await show();

  await fireEvent.press(screen.getByTestId("hike-delete"));
  await fireEvent.press(screen.getByText("Avbryt"));

  expect(mockDeleteHike).not.toHaveBeenCalled();
});

it("renames the walk on the screen and in the cached list", async () => {
  mockUpdateHike.mockImplementation(async (request) => hike({ name: request.name, parkingInfo: request.parkingInfo }));
  const { queryClient } = await show({ parkingInfo: "Grusplan" });

  await fireEvent.press(screen.getByTestId("hike-edit"));
  expect(screen.getByTestId("edit-name").props.value).toBe("Kvällspromenad");
  expect(screen.getByTestId("edit-parkingInfo").props.value).toBe("Grusplan");

  // keep-comment: a refetch that never lands, so the list shows only the patched cache
  mockGetHikes.mockReturnValue(new Promise(() => {}));
  await fireEvent.changeText(screen.getByTestId("edit-name"), "Morgonrundan");
  await fireEvent.press(screen.getByTestId("edit-hike-save"));
  await flushUntil(() => !screen.queryByTestId("edit-name"));

  expect(mockUpdateHike).toHaveBeenCalledWith({
    hikeIdentifier: "hike-1",
    name: "Morgonrundan",
    gettingThere: null,
    parkingInfo: "Grusplan",
    description: null,
  });
  expect(screen.getByText("Morgonrundan")).toBeTruthy();
  const cached = queryClient.getQueryData<Hike[]>(["hikes", "me"]);
  expect(cached?.map((h) => h.name)).toEqual(["Annan runda", "Morgonrundan"]);
});

it("does not save a name shorter than three characters", async () => {
  await show();

  await fireEvent.press(screen.getByTestId("hike-edit"));
  await fireEvent.changeText(screen.getByTestId("edit-name"), "Ab");
  await fireEvent.press(screen.getByTestId("edit-hike-save"));

  expect(await screen.findByText("Namnet är för kort. Minst 3 tecken")).toBeTruthy();
  expect(mockUpdateHike).not.toHaveBeenCalled();
});

it("keeps the edit form open when the update fails", async () => {
  mockUpdateHike.mockRejectedValue(new Error("boom"));
  await show();

  await fireEvent.press(screen.getByTestId("hike-edit"));
  await fireEvent.changeText(screen.getByTestId("edit-name"), "Morgonrundan");
  await fireEvent.press(screen.getByTestId("edit-hike-save"));
  await settle();

  expect(mockUpdateHike).toHaveBeenCalled();
  expect(screen.getByTestId("edit-name")).toBeTruthy();
  expect(screen.getByText("Kvällspromenad")).toBeTruthy();
});

it("leaves a dialog opened since alone when a closed edit form is saved", async () => {
  let save: (updated: Hike) => void = () => {};
  mockUpdateHike.mockReturnValue(new Promise<Hike>((resolve) => (save = resolve)));
  await show();

  await fireEvent.press(screen.getByTestId("hike-edit"));
  await fireEvent.changeText(screen.getByTestId("edit-name"), "Morgonrundan");
  await fireEvent.press(screen.getByTestId("edit-hike-save"));
  await flushUntil(() => mockUpdateHike.mock.calls.length > 0);
  await fireEvent.press(screen.getByLabelText("Stäng"));
  expect(screen.queryByTestId("edit-name")).toBeNull();
  await fireEvent.press(screen.getByTestId("hike-delete"));

  save(hike({ name: "Morgonrundan" }));
  await flushUntil(() => screen.queryByText("Morgonrundan"));
  await settle();

  expect(screen.getByText("Vill du ta bort promenaden?")).toBeTruthy();
});

it("opens the share form for an account that may write", async () => {
  await show();

  await fireEvent.press(screen.getByTestId("hike-share"));

  expect(screen.getByText("Dela med en vän")).toBeTruthy();
  expect(screen.queryByText("Du har blivit avstängd")).toBeNull();
});

it.each(["hike-share", "hike-edit"])("explains the ban instead of opening %s", async (testID) => {
  mockWriteBlocked = "banned";
  await show();

  await fireEvent.press(screen.getByTestId(testID));

  expect(screen.getByText("Du har blivit avstängd")).toBeTruthy();
  expect(screen.queryByText("Dela med en vän")).toBeNull();
  expect(screen.queryByTestId("edit-name")).toBeNull();
});

it.each<HikeFollowRoute>([
  "/(tabs)/(profile-stack)/hike-follow/[identifier]",
  "/(tabs)/(home)/hike-follow/[identifier]",
])("seeds the route and opens %s from the map", async (route) => {
  const { queryClient } = await show({}, route);

  // Read as the screen opens: at gcTime 0 an entry with no observer is collected next tick. keep-comment: why the read is inside navigate
  let seeded: unknown;
  mockNavigate.mockImplementationOnce(() => {
    seeded = queryClient.getQueryData(["hike-route", "hike-1"]);
  });

  await fireEvent.press(screen.getByLabelText("Visa kartvy"));

  expect(seeded).toBe(hike().coordinates);
  expect(mockNavigate).toHaveBeenCalledWith({
    pathname: route,
    params: { identifier: "hike-1", name: "Kvällspromenad" },
  });
});

it("splits the action row evenly and truncates a long name", async () => {
  await show({ name: "En osedvanligt lång promenadtitel som inte får tränga undan pennan" });

  expect(
    screen.getByText("En osedvanligt lång promenadtitel som inte får tränga undan pennan").props.numberOfLines,
  ).toBe(1);
  for (const id of ["hike-share", "hike-delete"]) {
    expect(screen.getByTestId(`${id}-container-outer-layer`)).toHaveStyle({ flex: 1 });
  }
});

it("draws the facts and the info as cards on the surface colour", async () => {
  await show({ description: "Blött efter spången" });

  for (const id of ["hike-facts", "hike-info-card"]) {
    expect(screen.getByTestId(id)).toHaveStyle({
      backgroundColor: AppDefaultTheme.colors.surface,
      borderRadius: SURFACE_BORDER_RADIUS,
    });
  }
});

it("leaves the info card out when the walk has nothing to tell", async () => {
  await show();

  expect(screen.queryByTestId("hike-info-card")).toBeNull();
});

it("pins the buttons to the bottom of a short screen", async () => {
  await show();

  expect(screen.getByTestId("hike-bottom")).toHaveStyle({ marginTop: "auto" });
});

it("sets the facts in the same type as the trail's info card", async () => {
  await show();

  expect(screen.getByText("Längd")).toHaveStyle({ fontSize: 11, fontWeight: "600", textTransform: "uppercase" });
  expect(screen.getByText("Längd").props.style).not.toEqual(
    expect.arrayContaining([expect.objectContaining({ fontFamily: expect.anything() })]),
  );
  expect(screen.getByText("4.2 km")).toHaveStyle({ fontSize: 14 });
});

describe("images", () => {
  const photo = (n: number) => ({ identifier: `img-${n}`, imageUrl: `https://media.stigvidd.se/hikes/${n}.jpg` });

  it("invites the owner to add images to a walk that has none", async () => {
    await show();

    expect(screen.getByTestId("image-strip-empty")).toBeTruthy();
  });

  it("picks only as many as still fit, then uploads them", async () => {
    mockPickImages.mockResolvedValue(["file:///a.jpg"]);
    mockUploadImage.mockResolvedValue(photo(9));
    await show({ images: [photo(1), photo(2), photo(3)] });

    await fireEvent.press(screen.getByTestId("image-strip-add"));
    await flushUntil(() => mockUploadImage.mock.calls.length > 0);

    expect(mockPickImages).toHaveBeenCalledWith({ limit: 7 });
    expect(mockUploadImage).toHaveBeenCalledWith("hike-1", "file:///a.jpg");
  });

  it("uploads nothing when the picker comes back empty-handed", async () => {
    mockPickImages.mockResolvedValue(null);
    await show();

    await fireEvent.press(screen.getByTestId("image-strip-empty"));
    await settle();

    expect(mockUploadImage).not.toHaveBeenCalled();
  });

  it("shows a banned account the dialog instead of the picker", async () => {
    mockWriteBlocked = "banned";
    await show();

    await fireEvent.press(screen.getByTestId("image-strip-empty"));
    await settle();

    expect(mockPickImages).not.toHaveBeenCalled();
  });

  it("opens the viewer on the tapped image", async () => {
    await show({ images: [photo(1), photo(2)] });

    await fireEvent.press(defined(screen.getAllByTestId("image-strip-thumb")[1], "second thumb"));
    await settle();

    expect(screen.getByTestId("image-viewer-list").props.initialScrollIndex).toBe(1);
  });

  it("deletes the image whose cross is pressed, once the owner confirms", async () => {
    await show({ images: [photo(1), photo(2)] });

    await fireEvent.press(defined(screen.getAllByTestId("image-strip-remove")[1], "second cross"));
    await settle();
    expect(screen.getByText("Ta bort bilden?")).toBeTruthy();
    expect(mockDeleteImage).not.toHaveBeenCalled();

    await fireEvent.press(screen.getAllByText("Ta bort").at(-1) ?? screen.getByText("Ta bort"));
    await flushUntil(() => mockDeleteImage.mock.calls.length > 0);

    expect(mockDeleteImage).toHaveBeenCalledWith("hike-1", "img-2");
  });

  it("deletes nothing when the owner cancels", async () => {
    await show({ images: [photo(1)] });

    await fireEvent.press(defined(screen.getAllByTestId("image-strip-remove")[0], "cross"));
    await settle();
    await fireEvent.press(screen.getByText("Avbryt"));
    await settle();

    expect(mockDeleteImage).not.toHaveBeenCalled();
  });
});

describe("sharing", () => {
  async function shareWith(...nickNames: string[]) {
    mockGetFriends.mockResolvedValue(nickNames.map((nickName) => ({ identifier: `id-${nickName}`, nickName })));
    mockUpdateHike.mockResolvedValue(hike());
    const rendered = await show();

    await fireEvent.press(screen.getByTestId("hike-share"));
    await fireEvent.press(screen.getByText("Nästa"));
    await settle();
    for (const nickName of nickNames) await fireEvent.press(await screen.findByText(nickName));
    await fireEvent.press(
      screen.getByText(nickNames.length === 1 ? "Dela med 1 vän" : `Dela med ${nickNames.length} vänner`),
    );
    await flushUntil(() => mockTrack.mock.calls.length > 0);
    return rendered;
  }

  it("opens the share form with the friend from the profile already picked", async () => {
    mockShareWith = "anna";
    mockGetFriends.mockResolvedValue([
      { identifier: "id-anna", nickName: "anna" },
      { identifier: "id-bo", nickName: "bo" },
    ]);
    mockUpdateHike.mockResolvedValue(hike());
    await show();

    expect(screen.getByText("Dela med en vän")).toBeTruthy();
    await fireEvent.press(screen.getByText("Nästa"));
    await settle();
    await screen.findByText("bo");
    await fireEvent.press(screen.getByText("Dela med 1 vän"));
    await flushUntil(() => mockTrack.mock.calls.length > 0);

    expect(mockShareHike).toHaveBeenCalledWith({
      hikeIdentifier: "hike-1",
      sharedWithNames: ["anna"],
      allowResharing: false,
    });
  });

  it("shares with every picked friend and counts them, not who they are", async () => {
    const { store } = await shareWith("bertil", "cissi");

    expect(mockShareHike).toHaveBeenCalledWith({
      hikeIdentifier: "hike-1",
      sharedWithNames: ["bertil", "cissi"],
      allowResharing: false,
    });
    expect(store.get(snackbarAtom)).toMatchObject({ visible: true, type: "success" });
    await flushUntil(() => mockGetOutgoing.mock.calls.length > 1);
    expect(mockTrack).toHaveBeenCalledWith("hike.shared", {
      kind: "share",
      outcome: "success",
      recipientCount: 2,
      allowResharing: false,
    });
  });

  it("asks to pick again when a picked friend is no longer one", async () => {
    mockShareHike.mockRejectedValue(new ApiError("gone", 404));

    const { store } = await shareWith("bertil");

    expect(store.get(snackbarAtom)).toMatchObject({
      visible: true,
      type: "error",
      message: "Någon du valde är inte längre din vän. Välj igen.",
    });
    expect(mockGetFriends.mock.calls.length).toBeGreaterThan(1);
    expect(mockTrack).toHaveBeenCalledWith(
      "hike.shared",
      expect.objectContaining({ outcome: "recipient_unavailable" }),
    );
  });

  function sent(hikeIdentifier: string, ...nickNames: string[]) {
    return {
      hikeIdentifier,
      hikeName: "Kvällspromenad",
      hikeLength: 4.2,
      duration: 5_400_000,
      coordinates: "[]",
      isOwnHike: true,
      lastSharedAt: "2026-10-20T10:00:00Z",
      recipients: nickNames.map((nickName) => ({
        identifier: `id-${nickName}`,
        nickName,
        sharedAt: "2026-10-20T10:00:00Z",
      })),
    };
  }

  it("says who the walk was shared with, and lists them on request", async () => {
    mockGetOutgoing.mockResolvedValue([sent("other", "ola"), sent("hike-1", "anna", "bo")]);
    await show();
    await flushUntil(() => screen.queryByTestId("share-recipients-row"));

    expect(screen.getByText("Delad med 2")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("share-recipients-row"));

    const rows = screen.getAllByTestId("share-recipient");
    expect(rows).toHaveLength(2);
    expect(screen.getByText("anna")).toBeTruthy();
    expect(screen.queryByText("ola")).toBeNull();
    expect(screen.getAllByText(`Delad ${formatDate("2026-10-20T10:00:00Z")}`)).toHaveLength(2);
  });

  it("goes from the list of recipients to sharing with more", async () => {
    mockGetOutgoing.mockResolvedValue([sent("hike-1", "anna")]);
    await show();
    await flushUntil(() => screen.queryByTestId("share-recipients-row"));

    await fireEvent.press(screen.getByTestId("share-recipients-row"));
    await fireEvent.press(screen.getByTestId("share-more"));

    expect(screen.getByText("Dela med en vän")).toBeTruthy();
  });

  it("shows a banned account the ban rather than a form opened from the profile", async () => {
    mockWriteBlocked = "banned";
    mockShareWith = "anna";
    await show();

    expect(screen.getByText("Du har blivit avstängd")).toBeTruthy();
    expect(screen.queryByText("Dela med en vän")).toBeNull();
  });

  it("shows a banned account the ban rather than sharing with more", async () => {
    mockWriteBlocked = "banned";
    mockGetOutgoing.mockResolvedValue([sent("hike-1", "anna")]);
    await show();
    await flushUntil(() => screen.queryByTestId("share-recipients-row"));

    await fireEvent.press(screen.getByTestId("share-recipients-row"));
    await fireEvent.press(screen.getByTestId("share-more"));

    expect(screen.getByText("Du har blivit avstängd")).toBeTruthy();
    expect(screen.queryByText("Dela med en vän")).toBeNull();
  });

  it.each([
    ["succeeded", undefined],
    ["failed", new ApiError("boom", 500)],
  ])("closes the share form once the share has %s", async (_outcome, error) => {
    if (error) mockShareHike.mockRejectedValue(error);
    await shareWith("bertil");
    await flushUntilGone(() => screen.queryByText("Dela med 1 vän"));

    expect(screen.queryByText("Dela med 1 vän")).toBeNull();
  });

  it("refreshes who the walk was shared with after a share", async () => {
    await shareWith("bertil");
    await flushUntil(() => mockGetOutgoing.mock.calls.length > 1);

    expect(mockGetOutgoing).toHaveBeenCalledTimes(2);
  });

  it("refreshes the sent shares once the walk is deleted", async () => {
    await show();
    await flushUntil(() => mockGetOutgoing.mock.calls.length > 0);

    await confirmDelete();
    await flushUntil(() => mockBack.mock.calls.length > 0);

    expect(mockGetOutgoing.mock.calls.length).toBeGreaterThan(1);
  });

  it("shows no recipients row for a walk that was never shared", async () => {
    mockGetOutgoing.mockResolvedValue([sent("other", "ola")]);
    await show();
    await settle();

    expect(screen.queryByTestId("share-recipients-row")).toBeNull();
  });

  it.each([
    [500, "error"],
    [403, "not_allowed"],
  ])("reports a %s as a plain error", async (status, outcome) => {
    mockShareHike.mockRejectedValue(new ApiError("boom", status));

    const { store } = await shareWith("bertil");

    expect(store.get(snackbarAtom)).toMatchObject({
      visible: true,
      type: "error",
      message: "Något gick fel försök igen senare.",
    });
    expect(mockTrack).toHaveBeenCalledWith("hike.shared", expect.objectContaining({ kind: "share", outcome }));
  });
});

describe("publishing", () => {
  const expandPublish = async () => {
    await fireEvent.press(screen.getByTestId("publish-hike-accordion"));
    await settle();
  };

  it("keeps the publish step folded away until it is opened", async () => {
    await show();
    await settle();

    expect(screen.getByTestId("publish-hike-accordion")).toBeTruthy();
    expect(screen.queryByTestId("hike-publish")).toBeNull();
  });

  it("offers to publish a walk that has not been sent in", async () => {
    await show();
    await settle();
    await expandPublish();

    expect(screen.getByTestId("hike-publish")).toBeTruthy();
    expect(screen.queryByTestId("publish-hike-pending")).toBeNull();
  });

  it("says the walk is waiting instead of offering it again", async () => {
    mockGetSubmissions.mockResolvedValue([
      {
        identifier: "s1",
        name: "x",
        trailLength: 1,
        status: "Pending",
        createdAt: "",
        sourceHikeIdentifier: "hike-1",
        likeCount: 0,
      },
    ]);
    await show();
    await flushUntil(() => screen.queryByTestId("publish-hike-pending"));

    expect(screen.getByTestId("publish-hike-pending")).toBeTruthy();
    expect(screen.queryByTestId("hike-publish")).toBeNull();
  });

  it("shows when the walk was published instead of offering it again", async () => {
    mockGetSubmissions.mockResolvedValue([
      {
        identifier: "s1",
        name: "x",
        trailLength: 1,
        status: "Approved",
        createdAt: "2026-10-01T10:00:00Z",
        decidedAt: "2026-10-05T10:00:00Z",
        sourceHikeIdentifier: "hike-1",
        publishedTrailIdentifier: "trail-9",
        likeCount: 0,
      },
    ]);
    await show();
    await flushUntil(() => screen.queryByTestId("publish-hike-published"));

    expect(screen.getByTestId("publish-hike-published")).toHaveTextContent(
      `Publicerad ${formatDate("2026-10-05T10:00:00Z")}`,
    );
    expect(screen.queryByTestId("publish-hike-accordion")).toBeNull();
  });

  it("says the limit is reached instead of offering it when enough other walks are waiting", async () => {
    mockGetSubmissions.mockResolvedValue(
      Array.from({ length: MAX_PENDING_SUBMISSIONS }, (_, i) => ({
        identifier: `s${i}`,
        name: "x",
        trailLength: 1,
        status: "Pending",
        createdAt: "",
        sourceHikeIdentifier: `other-hike-${i}`,
        likeCount: 0,
      })),
    );
    await show();
    await flushUntil(() => screen.queryByTestId("publish-hike-limit"));

    expect(screen.getByTestId("publish-hike-limit")).toHaveTextContent(
      `Du har redan ${MAX_PENDING_SUBMISSIONS} promenader som väntar på granskning. Du kan publicera fler när de är granskade.`,
    );
    expect(screen.queryByTestId("publish-hike-accordion")).toBeNull();
  });

  it("reads the submissions again on every visit, so a review since the last one shows at once", async () => {
    mockGetSubmissions.mockResolvedValue(
      Array.from({ length: MAX_PENDING_SUBMISSIONS }, (_, i) => ({
        identifier: `s${i}`,
        name: "x",
        trailLength: 1,
        status: "Pending",
        createdAt: "",
        sourceHikeIdentifier: `other-hike-${i}`,
        likeCount: 0,
      })),
    );
    const { rerender } = await show();
    await flushUntil(() => screen.queryByTestId("publish-hike-limit"));

    mockGetSubmissions.mockResolvedValue([]);
    await rerender(<View />);
    await rerender(<HikeDetailsScreen hikeFollowRoute={PROFILE_FOLLOW} />);
    await flushUntil(() => screen.queryByTestId("publish-hike-accordion"));

    expect(screen.getByTestId("publish-hike-accordion")).toBeTruthy();
    expect(screen.queryByTestId("publish-hike-limit")).toBeNull();
  });

  it("treats a walk as published even when the decision date is missing", async () => {
    mockGetSubmissions.mockResolvedValue([
      {
        identifier: "s1",
        name: "x",
        trailLength: 1,
        status: "Approved",
        createdAt: "2026-10-01T10:00:00Z",
        decidedAt: null,
        sourceHikeIdentifier: "hike-1",
        publishedTrailIdentifier: "trail-9",
        likeCount: 0,
      },
    ]);
    await show();
    await flushUntil(() => screen.queryByTestId("publish-hike-published"));

    expect(screen.getByTestId("publish-hike-published")).toHaveTextContent("Publicerad");
    expect(screen.queryByTestId("publish-hike-accordion")).toBeNull();
  });

  it("offers it again once the published trail has been removed", async () => {
    mockGetSubmissions.mockResolvedValue([
      {
        identifier: "s1",
        name: "x",
        trailLength: 1,
        status: "Approved",
        createdAt: "2026-10-01T10:00:00Z",
        decidedAt: "2026-10-05T10:00:00Z",
        sourceHikeIdentifier: "hike-1",
        publishedTrailIdentifier: null,
        likeCount: 0,
      },
    ]);
    await show();
    await settle();

    expect(screen.getByTestId("publish-hike-accordion")).toBeTruthy();
    expect(screen.queryByTestId("publish-hike-published")).toBeNull();
  });

  it("still offers it when only another walk is pending", async () => {
    mockGetSubmissions.mockResolvedValue([
      {
        identifier: "s1",
        name: "x",
        trailLength: 1,
        status: "Pending",
        createdAt: "",
        sourceHikeIdentifier: "other",
        likeCount: 0,
      },
    ]);
    await show();
    await settle();
    await expandPublish();

    expect(screen.getByTestId("hike-publish")).toBeTruthy();
  });

  it("opens the publish form", async () => {
    await show();
    await settle();
    await expandPublish();

    await fireEvent.press(screen.getByTestId("hike-publish"));
    await flushUntil(() => screen.queryByTestId("publish-submit"));

    expect(screen.getByTestId("publish-submit")).toBeTruthy();
  });

  it("leaves a dialog opened since alone when a closed publish form is sent", async () => {
    let send: () => void = () => {};
    mockCreateSubmission.mockReturnValue(new Promise<void>((resolve) => (send = resolve)));
    const { store } = await show({ description: "Fin runda längs sjön.", gettingThere: "Buss 1 från centrum." });
    await settle();
    await expandPublish();
    await fireEvent.press(screen.getByTestId("hike-publish"));
    await flushUntil(() => screen.queryByTestId("publish-submit"));
    await fireEvent.changeText(screen.getByTestId("publish-city"), "Borås");
    await fireEvent.press(screen.getByTestId("publish-consent"));
    await fireEvent.press(screen.getByTestId("publish-difficulty-2"));
    await fireEvent.press(screen.getByTestId("publish-submit"));
    await flushUntil(() => mockCreateSubmission.mock.calls.length > 0);

    await fireEvent.press(screen.getByTestId("publish-close"));
    expect(screen.queryByTestId("publish-submit")).toBeNull();
    await fireEvent.press(screen.getByTestId("hike-edit"));
    send();
    await flushUntil(() => store.get(snackbarAtom).visible);
    await settle();

    expect(screen.getByTestId("edit-name")).toBeTruthy();
  });

  it("keeps a banned user out of the form", async () => {
    mockWriteBlocked = "banned";
    await show();
    await settle();
    await expandPublish();

    await fireEvent.press(screen.getByTestId("hike-publish"));
    await settle();

    expect(screen.queryByTestId("publish-submit")).toBeNull();
  });

  const submission = (status: string) => ({
    identifier: "s1",
    name: "x",
    trailLength: 1,
    status,
    createdAt: "",
    sourceHikeIdentifier: "hike-1",
    likeCount: 0,
  });
  const submissionNote = /Ditt inskick för publicering påverkas inte/;

  it.each(["Pending", "Approved"])("says a %s submission outlives the walk before deleting it", async (status) => {
    mockGetSubmissions.mockResolvedValue([submission(status)]);
    await show();
    await settle();

    await fireEvent.press(screen.getByTestId("hike-delete"));

    expect(screen.getByText(submissionNote)).toBeTruthy();
  });

  it("says nothing about a submission that was rejected", async () => {
    mockGetSubmissions.mockResolvedValue([submission("Rejected")]);
    await show();
    await settle();

    await fireEvent.press(screen.getByTestId("hike-delete"));

    expect(screen.queryByText(submissionNote)).toBeNull();
  });

  it("says a pending submission keeps its copy of a deleted photo", async () => {
    mockGetSubmissions.mockResolvedValue([submission("Pending")]);
    await show({ images: [{ identifier: "img-1", imageUrl: "https://media.stigvidd.se/hikes/1.jpg" }] });
    await settle();

    await fireEvent.press(defined(screen.getAllByTestId("image-strip-remove")[0], "first cross"));
    await settle();

    expect(screen.getByText(/ligger kopian kvar där/)).toBeTruthy();
  });
});
