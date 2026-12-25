// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { hike, hikeSubmission } from "@/test/fixtures/hike";
import { track } from "@/services/analytics";
import { getOutgoingSharedHikes } from "@/api/shared-hikes";
import { getFriends } from "@/api/friends";
import { createHikeSubmission, getMyHikeSubmissions } from "@/api/hike-submissions";
import { pickImages } from "@/utils/image/pick-images";
import { ApiError } from "@/api/core/api-error";
import { snackbarAtom } from "@/atoms/snackbar-atoms";
import HikeDetailsScreen, { HikeFollowRoute } from "@/components/hike/hike-details-screen";
import { MAX_PENDING_SUBMISSIONS, SURFACE_BORDER_RADIUS } from "@/constants/constants";
import { AppDefaultTheme } from "@/constants/theme";
import { Hike, HikeSubmission } from "@/data/types";
import { settle } from "@/test/flush";
import { formatDate } from "@/utils/format/format-date";
import { defined } from "@/test/defined";
import { deferred } from "@/test/deferred";
import { renderWithProviders } from "@/test/render";
import { fireEvent, screen, userEvent, waitFor } from "@testing-library/react-native";
import { View } from "react-native";

const user = userEvent.setup();

const mockGetHikes = jest.fn();
const mockDeleteHike = jest.fn();
const mockUpdateHike = jest.fn();
const mockShareHike = jest.fn();
const mockUploadImage = jest.fn();
const mockDeleteImage = jest.fn();
const mockPickImages = jest.mocked(pickImages);
const mockNavigate = jest.fn();
const mockBack = jest.fn();
let mockIdentifier = "hike-1";
let mockShareWith: string | undefined;
let mockIsAuthenticated = true;
jest.mock("@/api/hikes", () => ({
  getAllHikesByUserId: (...args: unknown[]) => mockGetHikes(...args),
  deleteHike: (...args: unknown[]) => mockDeleteHike(...args),
  shareHike: (...args: unknown[]) => mockShareHike(...args),
  updateHike: (...args: unknown[]) => mockUpdateHike(...args),
  uploadHikeImage: (...args: unknown[]) => mockUploadImage(...args),
  deleteHikeImage: (...args: unknown[]) => mockDeleteImage(...args),
}));

jest.mock("@/utils/image/pick-images");

const mockCreateSubmission = jest.mocked(createHikeSubmission);
const mockGetSubmissions = jest.mocked(getMyHikeSubmissions);
jest.mock("@/api/hike-submissions");

const mockGetFriends = jest.mocked(getFriends);
jest.mock("@/api/friends");

const mockGetOutgoing = jest.mocked(getOutgoingSharedHikes);
jest.mock("@/api/shared-hikes");

const mockTrack = jest.mocked(track);
jest.mock("@/services/analytics");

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

async function show(overrides: Partial<Hike> = {}, hikeFollowRoute: HikeFollowRoute = PROFILE_FOLLOW) {
  mockGetHikes.mockResolvedValue([hike({ identifier: "other", name: "Annan runda" }), hike(overrides)]);
  const rendered = await renderWithProviders(<HikeDetailsScreen hikeFollowRoute={hikeFollowRoute} />);
  const loaded = () => screen.queryByTestId("hike-share") ?? screen.queryByText("Hittades inte");
  await waitFor(() => expect(loaded()).toBeOnTheScreen());
  return rendered;
}

async function confirmDelete() {
  await user.press(screen.getByRole("button", { name: "Ta bort" }));
  // The dialog repeats the label of the button that opened it; the confirm is the second. keep-comment: why index 1
  await user.press(defined(screen.getAllByText("Ta bort")[1], "second Ta bort"));
}

beforeEach(() => {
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
});

it("shows the walk from the list that matches the route's identifier", async () => {
  await show();

  expect(mockGetHikes).toHaveBeenCalledWith("me");
  expect(screen.getByText("Kvällspromenad")).toBeOnTheScreen();
  expect(screen.queryByText("Annan runda")).not.toBeOnTheScreen();
  expect(screen.getByText("Skapad")).toBeOnTheScreen();
  expect(screen.getByText("2026-05-04")).toBeOnTheScreen();
  expect(screen.getByText("4.2 km")).toBeOnTheScreen();
  expect(screen.getByText("01:30:00")).toBeOnTheScreen();
});

it("says the walk is gone when the list does not have it", async () => {
  mockIdentifier = "deleted-elsewhere";
  await show();

  expect(screen.getByText("Hittades inte")).toBeOnTheScreen();
  expect(screen.queryByTestId("hike-share")).not.toBeOnTheScreen();
});

it("asks for a sign-in instead of crashing once signed out", async () => {
  mockIsAuthenticated = false;
  await renderWithProviders(<HikeDetailsScreen hikeFollowRoute={PROFILE_FOLLOW} />);

  await expect(screen.findByText("Inte inloggad")).resolves.toBeOnTheScreen();
  expect(mockGetHikes).not.toHaveBeenCalled();
});

it("waits with a spinner while the list is on its way", async () => {
  mockGetHikes.mockReturnValue(new Promise(() => {}));
  await renderWithProviders(<HikeDetailsScreen hikeFollowRoute={PROFILE_FOLLOW} />);

  expect(screen.queryByText("Hittades inte")).not.toBeOnTheScreen();
  expect(screen.queryByTestId("hike-share")).not.toBeOnTheScreen();
});

it("offers a retry when the list could not be fetched", async () => {
  mockGetHikes.mockRejectedValueOnce(new Error("500"));
  await renderWithProviders(<HikeDetailsScreen hikeFollowRoute={PROFILE_FOLLOW} />);
  await screen.findByText("Försök igen");

  mockGetHikes.mockResolvedValue([hike()]);
  await user.press(screen.getByText("Försök igen"));
  await screen.findByTestId("hike-share");

  expect(screen.getByText("Kvällspromenad")).toBeOnTheScreen();
});

// The three info rows are what a shared walk carries; an empty one is a lone icon and a blank label. keep-comment: the failure the test guards
it("shows an info row only for the fields the walk actually has", async () => {
  await show({ parkingInfo: "Grusplan vid vändplatsen" });

  expect(screen.getByText("Parkering")).toBeOnTheScreen();
  expect(screen.getByText("Grusplan vid vändplatsen")).toBeOnTheScreen();
  expect(screen.queryByText("Hitta hit")).not.toBeOnTheScreen();
  expect(screen.queryByText("Beskrivning")).not.toBeOnTheScreen();
});

it("shows no info rows at all for a walk without any", async () => {
  await show();

  for (const label of ["Hitta hit", "Parkering", "Beskrivning"]) {
    expect(screen.queryByText(label)).not.toBeOnTheScreen();
  }
  expect(screen.getByTestId("hike-delete")).toBeOnTheScreen();
});

it("deletes only after confirming, then leaves the screen", async () => {
  const { store } = await show();

  await user.press(screen.getByRole("button", { name: "Ta bort" }));
  expect(mockDeleteHike).not.toHaveBeenCalled();
  expect(screen.getByText("Vill du ta bort promenaden?")).toBeOnTheScreen();

  await user.press(defined(screen.getAllByText("Ta bort")[1], "second Ta bort"));

  expect(mockDeleteHike).toHaveBeenCalledWith("hike-1");
  expect(mockBack).toHaveBeenCalledTimes(1);
  expect(store.get(snackbarAtom)).toMatchObject({ visible: true, type: "success" });
});

it("keeps drawing the deleted walk while the screen pops", async () => {
  const { queryClient } = await show();

  mockGetHikes.mockResolvedValue([hike({ identifier: "other", name: "Annan runda" })]);
  await confirmDelete();
  await waitFor(() => expect(queryClient.getQueryData(["hikes", "me"])).toHaveLength(1));
  await settle();

  expect(screen.getByText("Kvällspromenad")).toBeOnTheScreen();
  expect(screen.queryByText("Hittades inte")).not.toBeOnTheScreen();
});

it("sends one delete however often the question is asked and confirmed", async () => {
  let finish: () => void = () => {};
  mockDeleteHike.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));
  await show();
  await user.press(screen.getByTestId("hike-delete"));
  const confirm = screen.getByTestId("alert-dialog-confirm");
  /* eslint-disable no-restricted-syntax -- user.press waits out a real press, and the closing dialog may be gone by then */
  await fireEvent.press(confirm);
  await fireEvent.press(confirm);
  /* eslint-enable no-restricted-syntax */
  await waitFor(() => expect(mockDeleteHike).toHaveBeenCalled());
  await waitFor(() => expect(screen.queryByTestId("alert-dialog-confirm")).not.toBeOnTheScreen());
  await user.press(screen.getByTestId("hike-delete"));
  expect(screen.queryByTestId("alert-dialog-confirm")).not.toBeOnTheScreen();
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
  await waitFor(() => expect(mockDeleteHike).toHaveBeenCalled());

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
  await waitFor(() => expect(store.get(snackbarAtom)).toMatchObject({ visible: true, type: "error" }));

  expect(mockBack).not.toHaveBeenCalled();
});

it("keeps the walk when the confirmation is dismissed", async () => {
  await show();

  await user.press(screen.getByRole("button", { name: "Ta bort" }));
  await user.press(screen.getByText("Avbryt"));

  expect(mockDeleteHike).not.toHaveBeenCalled();
});

it("renames the walk on the screen and in the cached list", async () => {
  mockUpdateHike.mockImplementation(async (request) => hike({ name: request.name, parkingInfo: request.parkingInfo }));
  const { queryClient } = await show({ parkingInfo: "Grusplan" });

  await user.press(screen.getByRole("button", { name: "Redigera" }));
  expect(screen.getByTestId("edit-name").props.value).toBe("Kvällspromenad");
  expect(screen.getByTestId("edit-parkingInfo").props.value).toBe("Grusplan");

  // keep-comment: a refetch that never lands, so the list shows only the patched cache
  mockGetHikes.mockReturnValue(new Promise(() => {}));
  await user.paste(screen.getByLabelText("Promenadnamn"), "Morgonrundan");
  await user.press(screen.getByRole("button", { name: "Spara" }));
  await waitFor(() => expect(screen.queryByTestId("edit-name")).not.toBeOnTheScreen());

  expect(mockUpdateHike).toHaveBeenCalledWith({
    hikeIdentifier: "hike-1",
    name: "Morgonrundan",
    gettingThere: null,
    parkingInfo: "Grusplan",
    description: null,
  });
  expect(screen.getByText("Morgonrundan")).toBeOnTheScreen();
  const cached = queryClient.getQueryData<Hike[]>(["hikes", "me"]);
  expect(cached?.map((h) => h.name)).toEqual(["Annan runda", "Morgonrundan"]);
});

it("does not save a name shorter than three characters", async () => {
  await show();

  await user.press(screen.getByRole("button", { name: "Redigera" }));
  await user.paste(screen.getByLabelText("Promenadnamn"), "Ab");
  await user.press(screen.getByRole("button", { name: "Spara" }));

  await expect(screen.findByText("Namnet är för kort. Minst 3 tecken")).resolves.toBeTruthy();
  expect(mockUpdateHike).not.toHaveBeenCalled();
});

it("keeps the edit form open when the update fails", async () => {
  mockUpdateHike.mockRejectedValue(new Error("boom"));
  await show();

  await user.press(screen.getByRole("button", { name: "Redigera" }));
  await user.paste(screen.getByLabelText("Promenadnamn"), "Morgonrundan");
  await user.press(screen.getByRole("button", { name: "Spara" }));

  expect(mockUpdateHike).toHaveBeenCalled();
  expect(screen.getByTestId("edit-name")).toBeOnTheScreen();
  expect(screen.getByText("Kvällspromenad")).toBeOnTheScreen();
});

it("leaves a dialog opened since alone when a closed edit form is saved", async () => {
  let save: (updated: Hike) => void = () => {};
  mockUpdateHike.mockReturnValue(new Promise<Hike>((resolve) => (save = resolve)));
  await show();

  await user.press(screen.getByTestId("hike-edit"));
  await user.paste(screen.getByTestId("edit-name"), "Morgonrundan");
  await user.press(screen.getByTestId("edit-hike-save"));
  await waitFor(() => expect(mockUpdateHike).toHaveBeenCalled());
  await user.press(screen.getByLabelText("Stäng"));
  expect(screen.queryByTestId("edit-name")).not.toBeOnTheScreen();
  await user.press(screen.getByTestId("hike-delete"));

  mockGetHikes.mockResolvedValue([hike({ name: "Morgonrundan" })]);
  save(hike({ name: "Morgonrundan" }));
  await screen.findByText("Morgonrundan");
  await settle();

  expect(screen.getByText("Vill du ta bort promenaden?")).toBeOnTheScreen();
});

it("opens the share form for an account that may write", async () => {
  await show();

  await user.press(screen.getByRole("button", { name: "Dela" }));

  expect(screen.getByText("Dela med en vän")).toBeOnTheScreen();
  expect(screen.queryByText("Du har blivit avstängd")).not.toBeOnTheScreen();
});

it.each(["Dela", "Redigera"])("explains the ban instead of opening %s", async (name) => {
  mockWriteBlocked = "banned";
  await show();

  await user.press(screen.getByRole("button", { name }));

  expect(screen.getByText("Du har blivit avstängd")).toBeOnTheScreen();
  expect(screen.queryByText("Dela med en vän")).not.toBeOnTheScreen();
  expect(screen.queryByTestId("edit-name")).not.toBeOnTheScreen();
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

  await user.press(await screen.findByLabelText("Visa kartvy"));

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

  expect(screen.queryByTestId("hike-info-card")).not.toBeOnTheScreen();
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

    expect(screen.getByTestId("image-strip-empty")).toBeOnTheScreen();
  });

  it("picks only as many as still fit, then uploads them", async () => {
    mockPickImages.mockResolvedValue(["file:///a.jpg"]);
    mockUploadImage.mockResolvedValue(photo(9));
    await show({ images: [photo(1), photo(2), photo(3)] });

    await user.press(screen.getByRole("button", { name: "Lägg till" }));
    await waitFor(() => expect(mockUploadImage).toHaveBeenCalled());

    expect(mockPickImages).toHaveBeenCalledWith({ limit: 7 });
    expect(mockUploadImage).toHaveBeenCalledWith("hike-1", "file:///a.jpg");
  });

  it("uploads nothing when the picker comes back empty-handed", async () => {
    mockPickImages.mockResolvedValue(null);
    await show();

    await user.press(screen.getByRole("button", { name: "Lägg till bilder" }));

    expect(mockUploadImage).not.toHaveBeenCalled();
  });

  it("shows a banned account the dialog instead of the picker", async () => {
    mockWriteBlocked = "banned";
    await show();

    await user.press(screen.getByRole("button", { name: "Lägg till bilder" }));

    expect(mockPickImages).not.toHaveBeenCalled();
  });

  it("opens the viewer on the tapped image", async () => {
    await show({ images: [photo(1), photo(2)] });

    await user.press(screen.getByRole("imagebutton", { name: "Visa bild 2 av 2" }));

    expect(screen.getByTestId("image-viewer-list").props.initialScrollIndex).toBe(1);
  });

  it("deletes the image whose cross is pressed, once the owner confirms", async () => {
    await show({ images: [photo(1), photo(2)] });

    await user.press(screen.getByRole("button", { name: "Ta bort bild 2 av 2" }));
    expect(screen.getByText("Ta bort bilden?")).toBeOnTheScreen();
    expect(mockDeleteImage).not.toHaveBeenCalled();

    await user.press(screen.getAllByText("Ta bort").at(-1) ?? screen.getByText("Ta bort"));
    await waitFor(() => expect(mockDeleteImage).toHaveBeenCalled());

    expect(mockDeleteImage).toHaveBeenCalledWith("hike-1", "img-2");
  });

  it("deletes nothing when the owner cancels", async () => {
    await show({ images: [photo(1)] });

    await user.press(screen.getByRole("button", { name: "Ta bort bild 1 av 1" }));
    await user.press(screen.getByText("Avbryt"));

    expect(mockDeleteImage).not.toHaveBeenCalled();
  });
});

describe("sharing", () => {
  async function shareWith(...nickNames: string[]) {
    mockGetFriends.mockResolvedValue(nickNames.map((nickName) => ({ identifier: `id-${nickName}`, nickName })));
    mockUpdateHike.mockResolvedValue(hike());
    const rendered = await show();

    await user.press(screen.getByRole("button", { name: "Dela" }));
    await user.press(screen.getByText("Nästa"));
    for (const nickName of nickNames) await user.press(await screen.findByText(nickName));
    await user.press(
      screen.getByText(nickNames.length === 1 ? "Dela med 1 vän" : `Dela med ${nickNames.length} vänner`),
    );
    await waitFor(() => expect(mockTrack).toHaveBeenCalled());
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

    expect(screen.getByText("Dela med en vän")).toBeOnTheScreen();
    await user.press(screen.getByText("Nästa"));
    await screen.findByText("bo");
    await user.press(screen.getByText("Dela med 1 vän"));
    await waitFor(() => expect(mockTrack).toHaveBeenCalled());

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
    await waitFor(() => expect(mockGetOutgoing.mock.calls.length).toBeGreaterThan(1));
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
    await screen.findByTestId("share-recipients-row");

    expect(screen.getByText("Delad med 2")).toBeOnTheScreen();
    await user.press(screen.getByRole("button", { name: "Delad med 2" }));

    const rows = screen.getAllByTestId("share-recipient");
    expect(rows).toHaveLength(2);
    expect(screen.getByText("anna")).toBeOnTheScreen();
    expect(screen.queryByText("ola")).not.toBeOnTheScreen();
    expect(screen.getAllByText(`Delad ${formatDate("2026-10-20T10:00:00Z")}`)).toHaveLength(2);
  });

  it("goes from the list of recipients to sharing with more", async () => {
    mockGetOutgoing.mockResolvedValue([sent("hike-1", "anna")]);
    await show();
    await screen.findByTestId("share-recipients-row");

    await user.press(screen.getByRole("button", { name: "Delad med 1" }));
    await user.press(screen.getByRole("button", { name: "Dela med fler" }));

    expect(screen.getByText("Dela med en vän")).toBeOnTheScreen();
  });

  it("shows a banned account the ban rather than a form opened from the profile", async () => {
    mockWriteBlocked = "banned";
    mockShareWith = "anna";
    await show();

    expect(screen.getByText("Du har blivit avstängd")).toBeOnTheScreen();
    expect(screen.queryByText("Dela med en vän")).not.toBeOnTheScreen();
  });

  it("shows a banned account the ban rather than sharing with more", async () => {
    mockWriteBlocked = "banned";
    mockGetOutgoing.mockResolvedValue([sent("hike-1", "anna")]);
    await show();
    await screen.findByTestId("share-recipients-row");

    await user.press(screen.getByRole("button", { name: "Delad med 1" }));
    await user.press(screen.getByRole("button", { name: "Dela med fler" }));

    expect(screen.getByText("Du har blivit avstängd")).toBeOnTheScreen();
    expect(screen.queryByText("Dela med en vän")).not.toBeOnTheScreen();
  });

  it.each([
    ["succeeded", undefined],
    ["failed", new ApiError("boom", 500)],
  ])("closes the share form once the share has %s", async (_outcome, error) => {
    if (error) mockShareHike.mockRejectedValue(error);
    await shareWith("bertil");
    await waitFor(() => expect(screen.queryByText("Dela med 1 vän")).not.toBeOnTheScreen());
  });

  it("refreshes who the walk was shared with after a share", async () => {
    await shareWith("bertil");
    await waitFor(() => expect(mockGetOutgoing.mock.calls.length).toBeGreaterThan(1));

    expect(mockGetOutgoing).toHaveBeenCalledTimes(2);
  });

  it("refreshes the sent shares once the walk is deleted", async () => {
    await show();
    await waitFor(() => expect(mockGetOutgoing).toHaveBeenCalled());

    await confirmDelete();
    await waitFor(() => expect(mockBack).toHaveBeenCalled());

    expect(mockGetOutgoing.mock.calls.length).toBeGreaterThan(1);
  });

  it("shows no recipients row for a walk that was never shared", async () => {
    mockGetOutgoing.mockResolvedValue([sent("other", "ola")]);
    await show();
    await settle();

    expect(screen.queryByTestId("share-recipients-row")).not.toBeOnTheScreen();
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
    await user.press(screen.getByRole("button", { name: "Publicera som led" }));
  };

  it("keeps the publish step folded away until it is opened", async () => {
    await show();
    await settle();

    expect(screen.getByTestId("publish-hike-accordion")).toBeOnTheScreen();
    expect(screen.queryByTestId("hike-publish")).not.toBeOnTheScreen();
  });

  it("offers to publish a walk that has not been sent in", async () => {
    await show();
    await settle();
    await expandPublish();

    expect(screen.getByTestId("hike-publish")).toBeOnTheScreen();
    expect(screen.queryByTestId("publish-hike-pending")).not.toBeOnTheScreen();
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
    expect(await screen.findByTestId("publish-hike-pending")).toBeOnTheScreen();
    expect(screen.queryByTestId("hike-publish")).not.toBeOnTheScreen();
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
    await screen.findByTestId("publish-hike-published");

    expect(screen.getByTestId("publish-hike-published")).toHaveTextContent(
      `Publicerad ${formatDate("2026-10-05T10:00:00Z")}`,
    );
    expect(screen.queryByTestId("publish-hike-accordion")).not.toBeOnTheScreen();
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
    await screen.findByTestId("publish-hike-limit");

    expect(screen.getByTestId("publish-hike-limit")).toHaveTextContent(
      `Du har redan ${MAX_PENDING_SUBMISSIONS} promenader som väntar på granskning. Du kan publicera fler när de är granskade.`,
    );
    expect(screen.queryByTestId("publish-hike-accordion")).not.toBeOnTheScreen();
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
    await screen.findByTestId("publish-hike-limit");

    mockGetSubmissions.mockResolvedValue([]);
    await rerender(<View />);
    await rerender(<HikeDetailsScreen hikeFollowRoute={PROFILE_FOLLOW} />);
    expect(await screen.findByTestId("publish-hike-accordion")).toBeOnTheScreen();
    expect(screen.queryByTestId("publish-hike-limit")).not.toBeOnTheScreen();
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
    await screen.findByTestId("publish-hike-published");

    expect(screen.getByTestId("publish-hike-published")).toHaveTextContent("Publicerad");
    expect(screen.queryByTestId("publish-hike-accordion")).not.toBeOnTheScreen();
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

    expect(screen.getByTestId("publish-hike-accordion")).toBeOnTheScreen();
    expect(screen.queryByTestId("publish-hike-published")).not.toBeOnTheScreen();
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

    expect(screen.getByTestId("hike-publish")).toBeOnTheScreen();
  });

  it("opens the publish form", async () => {
    await show();
    await expandPublish();

    await user.press(screen.getByRole("button", { name: "Gå vidare till publicering" }));
    expect(await screen.findByTestId("publish-submit")).toBeOnTheScreen();
  });

  it("leaves a dialog opened since alone when a closed publish form is sent", async () => {
    const sending = deferred<HikeSubmission>();
    mockCreateSubmission.mockReturnValue(sending.promise);
    const { store } = await show({ description: "Fin runda längs sjön.", gettingThere: "Buss 1 från centrum." });
    await settle();
    await expandPublish();
    await user.press(screen.getByTestId("hike-publish"));
    await screen.findByTestId("publish-submit");
    await user.paste(screen.getByTestId("publish-city"), "Borås");
    await user.press(screen.getByTestId("publish-consent"));
    await user.press(screen.getByTestId("publish-difficulty-2"));
    await user.press(screen.getByTestId("publish-submit"));
    await waitFor(() => expect(mockCreateSubmission).toHaveBeenCalled());

    await user.press(screen.getByTestId("publish-close"));
    expect(screen.queryByTestId("publish-submit")).not.toBeOnTheScreen();
    await user.press(screen.getByTestId("hike-edit"));
    sending.resolve(hikeSubmission());
    await waitFor(() => expect(store.get(snackbarAtom).visible).toBe(true));
    await settle();

    expect(screen.getByTestId("edit-name")).toBeOnTheScreen();
  });

  it("keeps a banned user out of the form", async () => {
    mockWriteBlocked = "banned";
    await show();
    await settle();
    await expandPublish();

    await user.press(screen.getByRole("button", { name: "Gå vidare till publicering" }));

    expect(screen.queryByTestId("publish-submit")).not.toBeOnTheScreen();
  });

  const submissionNote = /Ditt inskick för publicering påverkas inte/;

  it.each(["Pending", "Approved"] as const)(
    "says a %s submission outlives the walk before deleting it",
    async (status) => {
      mockGetSubmissions.mockResolvedValue([hikeSubmission({ status, sourceHikeIdentifier: "hike-1" })]);
      await show();
      await settle();

      await user.press(screen.getByRole("button", { name: "Ta bort" }));

      expect(screen.getByText(submissionNote)).toBeOnTheScreen();
    },
  );

  it("says nothing about a submission that was rejected", async () => {
    mockGetSubmissions.mockResolvedValue([hikeSubmission({ status: "Rejected", sourceHikeIdentifier: "hike-1" })]);
    await show();
    await settle();

    await user.press(screen.getByRole("button", { name: "Ta bort" }));

    expect(screen.queryByText(submissionNote)).not.toBeOnTheScreen();
  });

  it("says a pending submission keeps its copy of a deleted photo", async () => {
    mockGetSubmissions.mockResolvedValue([hikeSubmission({ status: "Pending", sourceHikeIdentifier: "hike-1" })]);
    await show({ images: [{ identifier: "img-1", imageUrl: "https://media.stigvidd.se/hikes/1.jpg" }] });
    await settle();

    await user.press(screen.getByRole("button", { name: "Ta bort bild 1 av 1" }));

    expect(screen.getByText(/ligger kopian kvar där/)).toBeOnTheScreen();
  });
});
