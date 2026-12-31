// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { defined } from "@/test/defined";
import { pickImages } from "@/utils/image/pick-images";
import { createEvent, deleteEventImage, getEvent, inviteToEvent, setEventImage, updateEvent } from "@/api/events";
import { userAtom } from "@/atoms/auth-atoms";
import EventFormScreen from "@/components/event/event-form-screen";
import { HikingEvent } from "@/data/types";
import { settle } from "@/test/flush";
import { trackAppState } from "@/test/app-state";
import { renderWithProviders } from "@/test/render";
import { act, fireEvent, screen, userEvent, waitFor } from "@testing-library/react-native";

const user = userEvent.setup();

type DateProps = {
  visible: boolean;
  validRange?: { startDate: Date };
  onConfirm: (value: { date: Date }) => void;
};
type TimeProps = { visible: boolean; onConfirm: (value: { hours: number; minutes: number }) => void };
let mockDateProps: DateProps | null = null;
let mockTimeProps: TimeProps | null = null;

jest.mock("react-native-paper-dates", () => ({
  registerTranslation: jest.fn(),
  sv: {},
  en: {},
  DatePickerModal: (props: DateProps) => {
    if (props.visible) mockDateProps = props;
    return null;
  },
  TimePickerModal: (props: TimeProps) => {
    if (props.visible) mockTimeProps = props;
    return null;
  },
}));

const mockCreate = jest.mocked(createEvent);
const mockUpdate = jest.mocked(updateEvent);
const mockGetEvent = jest.mocked(getEvent);
const mockInvite = jest.mocked(inviteToEvent);

jest.mock("@/api/events");

const mockSetImage = jest.mocked(setEventImage);
const mockDeleteImage = jest.mocked(deleteEventImage);
const mockPickImages = jest.mocked(pickImages);
jest.mock("@/utils/image/pick-images");

jest.mock("@/api/trails", () => ({
  getAllTrails: () =>
    Promise.resolve([
      {
        identifier: "t1",
        name: "Rya åsar",
        trailLength: 4.5,
        city: "Borås",
        accessibility: false,
        classification: 1,
        averageRating: 0,
      },
    ]),
}));

jest.mock("@/api/friends", () => ({
  getFriends: () => Promise.resolve([{ identifier: "u2", nickName: "maja" }]),
  searchUsers: () => Promise.resolve([]),
}));

let mockParams: { identifier?: string } = {};
const mockReplace = jest.fn();
const mockBack = jest.fn();
jest.mock("@/hooks/auth/usePopToTopOnSignOut", () => ({ usePopToTopOnSignOut: () => {} }));

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => mockParams,
  router: {
    replace: (...args: unknown[]) => mockReplace(...args),
    back: () => mockBack(),
    navigate: jest.fn(),
    canGoBack: () => true,
  },
}));

jest.mock("@/utils/navigation", () => ({ guardedNavigate: (fn: () => void) => fn() }));

jest.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ isAuthenticated: true, logout: jest.fn() }),
}));

jest.mock("@/atoms/user-atoms", () => {
  const { atom } = jest.requireActual("jotai");
  return { stigviddUserAtom: atom({ data: { identifier: "me", nickName: "jag" } }) };
});

const TOMORROW = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);

async function render() {
  await renderWithProviders(<EventFormScreen />, {
    initialAtoms: [[userAtom, { id: "u1", email: "a@b.se", username: "jag" }]],
  });
  await screen.findByTestId("event-form-submit");
}

async function pickStart() {
  await user.press(screen.getByRole("button", { name: "Start" }));
  const date = mockDateProps;
  if (!date) throw new Error("expected the date picker");
  await act(() => date.onConfirm({ date: TOMORROW }));
  const time = mockTimeProps;
  if (!time) throw new Error("expected the time picker");
  await act(() => time.onConfirm({ hours: 18, minutes: 30 }));
}

async function tapMap(lon: number, lat: number) {
  await fireEvent(screen.getByTestId("maplibre-Map"), "press", { nativeEvent: { lngLat: [lon, lat] } });
}

function created(overrides: Partial<HikingEvent> = {}): HikingEvent {
  return {
    identifier: "new-1",
    title: "Kvällsvandring",
    description: "",
    startsAt: TOMORROW.toISOString(),
    participantCount: 1,
    interestedCount: 0,
    visibility: "Open",
    allowParticipantInvites: false,
    status: "Published",
    isPast: false,
    hasPendingInvite: false,
    myRole: "Organizer",
    permissions: {
      canEdit: true,
      canCancel: true,
      canDelete: true,
      canInvite: true,
      canJoin: false,
      canMarkInterested: false,
      canChangeRoles: true,
      canRemoveParticipants: true,
      canPinOrDeletePosts: true,
      canReadBoard: true,
      canPost: true,
    },
    ...overrides,
  };
}

beforeEach(() => {
  mockPickImages.mockResolvedValue(["file://picked.jpg"]);
  mockParams = {};
  mockDateProps = null;
  mockTimeProps = null;
  mockCreate.mockResolvedValue(created());
  mockUpdate.mockResolvedValue(created());
  mockInvite.mockResolvedValue(undefined);
});

describe("EventFormScreen", () => {
  it("shows what is missing and sends nothing", async () => {
    await render();

    await user.press(screen.getByRole("button", { name: "Skapa" }));

    expect(screen.getByText("Ge evenemanget en titel.")).toBeOnTheScreen();
    expect(screen.getByText("Välj när evenemanget börjar.")).toBeOnTheScreen();
    expect(screen.getByText("Välj en led, en promenad eller en samlingsplats.")).toBeOnTheScreen();
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it("no longer offers yesterday as the start once the app comes back the day after", async () => {
    jest.useFakeTimers({ now: new Date(2026, 11, 28, 20) });
    const comeBack = trackAppState();
    await render();

    jest.setSystemTime(new Date(2026, 11, 29, 8));
    await comeBack();
    await user.press(screen.getByRole("button", { name: "Start" }));

    expect(mockDateProps?.validRange?.startDate).toEqual(new Date(2026, 11, 29));
  });

  it("creates an open event at a tapped meeting point and opens it in place of the form", async () => {
    await render();

    await user.type(screen.getByLabelText("Titel"), "Kvällsvandring");
    await pickStart();
    await tapMap(12.94, 57.72);
    await user.type(screen.getByLabelText("Namn på samlingsplatsen"), "Parkeringen");
    await user.type(screen.getByLabelText("Max antal deltagare"), "8");
    await user.press(screen.getByRole("button", { name: "Skapa" }));
    await waitFor(() => expect(mockReplace).toHaveBeenCalled());

    const [request] = defined(mockCreate.mock.calls[0], "the create request");
    expect(request).toMatchObject({
      title: "Kvällsvandring",
      visibility: "Open",
      meetingPointLongitude: 12.94,
      meetingPointLatitude: 57.72,
      meetingPointName: "Parkeringen",
      maxParticipants: 8,
    });
    const start = new Date(request.startsAt);
    expect([start.getHours(), start.getMinutes(), start.getDate()]).toEqual([18, 30, TOMORROW.getDate()]);
    expect(mockReplace).toHaveBeenCalledWith({
      pathname: "/(tabs)/events/event/[identifier]",
      params: { identifier: "new-1" },
    });
  });

  it("sends the same key when a failed create is sent again", async () => {
    mockCreate.mockRejectedValueOnce(new Error("offline"));
    await render();

    await user.type(screen.getByLabelText("Titel"), "Kvällsvandring");
    await pickStart();
    await tapMap(12.94, 57.72);
    await user.press(screen.getByRole("button", { name: "Skapa" }));
    await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByRole("button", { name: "Skapa" })).toBeEnabled());
    await user.press(screen.getByRole("button", { name: "Skapa" }));
    await waitFor(() => expect(mockReplace).toHaveBeenCalled());

    const [first, retry] = mockCreate.mock.calls.map(([request]) => request.clientRequestId);
    expect(first).toEqual(expect.any(String));
    expect(retry).toBe(first);
  });

  it("follows a trail picked from the route picker", async () => {
    await render();
    await user.type(screen.getByLabelText("Titel"), "Kvällsvandring");
    await pickStart();

    await user.press(screen.getByRole("button", { name: "Välj led eller promenad" }));
    await screen.findByTestId("event-route-trail-t1");
    await user.press(screen.getByRole("button", { name: "Rya åsar Borås · 4,5 km" }));
    await screen.findByTestId("event-form-route");
    await user.press(screen.getByRole("button", { name: "Skapa" }));
    await waitFor(() => expect(mockCreate).toHaveBeenCalled());

    expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ trailIdentifier: "t1", hikeIdentifier: null }));
  });

  it("invites the chosen people once a private event exists", async () => {
    await render();
    await user.type(screen.getByLabelText("Titel"), "Kvällsvandring");
    await pickStart();
    await tapMap(12.94, 57.72);
    await user.press(screen.getByRole("radio", { name: "Privat Bara de du bjuder in" }));

    await user.press(screen.getByRole("button", { name: "Välj personer" }));
    await screen.findByTestId("user-picker-row-maja");
    await user.press(screen.getByRole("checkbox", { name: "maja" }));
    await user.press(screen.getByText("Bjud in (1)"));
    await screen.findByTestId("event-form-invitee-maja");

    expect(screen.getByText("Skapa och bjud in 1")).toBeOnTheScreen();
    await user.press(screen.getByRole("button", { name: "Skapa och bjud in 1" }));
    await waitFor(() => expect(mockInvite).toHaveBeenCalled());

    expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ visibility: "Private" }));
    expect(mockInvite).toHaveBeenCalledWith("new-1", ["maja"]);
  });

  it("edits without offering visibility and asks to drop a removed own route", async () => {
    mockParams = { identifier: "e1" };
    mockGetEvent.mockResolvedValue(
      created({
        identifier: "e1",
        meetingPointLongitude: 12.94,
        meetingPointLatitude: 57.72,
        route: { kind: "Own", lengthMeters: 3000 },
      }),
    );
    await render();
    await screen.findByTestId("event-form-route");

    expect(screen.queryByTestId("event-form-private")).not.toBeOnTheScreen();
    await user.press(screen.getByRole("button", { name: "Ta bort rutten" }));
    await user.press(screen.getByRole("button", { name: "Spara" }));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());

    expect(mockUpdate).toHaveBeenCalledWith("e1", expect.objectContaining({ removeRoute: true }));
    expect(mockBack).toHaveBeenCalled();
  });

  it("uploads a picked cover with the framing the user dragged it to", async () => {
    mockSetImage.mockResolvedValue({ identifier: "img-1", imageUrl: "https://media/new.jpg" });
    await render();
    await user.type(screen.getByLabelText("Titel"), "Kvällsvandring");
    await pickStart();
    await tapMap(12.94, 57.72);
    await user.press(screen.getByRole("button", { name: "Lägg till omslagsbild (valfritt)" }));
    await screen.findByTestId("event-form-cover-image");
    await fireEvent(screen.getByTestId("event-form-cover"), "layout", {
      nativeEvent: { layout: { width: 300, height: 150 } },
    });
    await fireEvent(screen.getByTestId("event-form-cover-image"), "load", {
      nativeEvent: { source: { width: 1000, height: 1000 } },
    });
    const frame = screen.getByTestId("event-form-cover-frame");
    await fireEvent(frame, "responderGrant", { nativeEvent: { pageY: 100 } });
    await fireEvent(frame, "responderMove", { nativeEvent: { pageY: 160 } });
    await fireEvent(frame, "responderRelease");

    await user.press(screen.getByRole("button", { name: "Skapa" }));
    await waitFor(() => expect(mockSetImage).toHaveBeenCalled());

    const [identifier, uri, focusY] = defined(mockSetImage.mock.calls[0], "the image upload");
    expect(identifier).toBe("new-1");
    expect(uri).toBe("file://picked.jpg");
    expect(focusY).toBeCloseTo(0.1);
  });

  it("drops an unsaved cover without asking the server to delete one", async () => {
    await render();
    await user.type(screen.getByLabelText("Titel"), "Kvällsvandring");
    await pickStart();
    await tapMap(12.94, 57.72);
    await user.press(screen.getByRole("button", { name: "Lägg till omslagsbild (valfritt)" }));
    await screen.findByTestId("event-form-cover-remove");
    expect(mockPickImages).toHaveBeenCalledWith({ limit: 1 });
    await user.press(screen.getByRole("button", { name: "Ta bort" }));

    expect(screen.getByTestId("event-form-cover-add")).toBeOnTheScreen();
    await user.press(screen.getByRole("button", { name: "Skapa" }));
    await waitFor(() => expect(mockCreate).toHaveBeenCalled());
    await settle();

    expect(mockSetImage).not.toHaveBeenCalled();
    expect(mockDeleteImage).not.toHaveBeenCalled();
  });

  it("deletes a saved cover the user removed", async () => {
    mockParams = { identifier: "e1" };
    mockGetEvent.mockResolvedValue(
      created({
        identifier: "e1",
        meetingPointLongitude: 12.94,
        meetingPointLatitude: 57.72,
        imageUrl: "https://media/cover.jpg",
      }),
    );
    await render();
    await screen.findByTestId("event-form-cover-remove");

    await user.press(screen.getByRole("button", { name: "Ta bort" }));
    await user.press(screen.getByRole("button", { name: "Spara" }));
    await waitFor(() => expect(mockDeleteImage).toHaveBeenCalled());

    expect(mockDeleteImage).toHaveBeenCalledWith("new-1");
  });
});
