// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { ApiError } from "@/api/core/api-error";
import { userAtom } from "@/atoms/auth-atoms";
import EventBoardScreen from "@/components/event/event-board-screen";
import { EventBoard, EventPost, HikingEvent } from "@/data/types";
import { settle } from "@/test/flush";
import { SeededAtom, renderWithProviders } from "@/test/render";
import { screen, userEvent, waitFor } from "@testing-library/react-native";
import { FlatList } from "react-native";

const user = userEvent.setup();

const mockGetEvent = jest.fn();
const mockGetPosts = jest.fn();
const mockCreatePost = jest.fn();
const mockUpdatePost = jest.fn();

jest.mock("@/api/events", () => ({
  getEvent: (...args: unknown[]) => mockGetEvent(...args),
  getEventPosts: (...args: unknown[]) => mockGetPosts(...args),
  createEventPost: (...args: unknown[]) => mockCreatePost(...args),
  updateEventPost: (...args: unknown[]) => mockUpdatePost(...args),
  markEventPostsRead: () => Promise.resolve(),
  deleteEventPost: jest.fn(),
  setEventPostPinned: jest.fn(),
  setEventMuted: jest.fn(),
}));

jest.mock("@/api/content-reports", () => ({
  getReportReasons: () => Promise.resolve(["Spam"]),
  createContentReport: jest.fn(),
}));

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ identifier: "e1" }),
  router: { navigate: jest.fn(), back: jest.fn(), canGoBack: () => true },
}));

jest.mock("expo-router/js-tabs", () => ({ useBottomTabBarHeight: () => 0 }));

jest.mock("@/hooks/auth/usePopToTopOnSignOut", () => ({ usePopToTopOnSignOut: () => {} }));

jest.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ isAuthenticated: true, logout: jest.fn() }),
}));

const PERMISSIONS = {
  canEdit: false,
  canCancel: false,
  canDelete: false,
  canInvite: false,
  canJoin: false,
  canMarkInterested: false,
  canChangeRoles: false,
  canRemoveParticipants: false,
  canPinOrDeletePosts: false,
  canReadBoard: true,
  canPost: true,
};

const EVENT: HikingEvent = {
  identifier: "e1",
  title: "Kvällsvandring",
  description: "",
  startsAt: "2026-11-05T17:30:00Z",
  participantCount: 3,
  interestedCount: 0,
  visibility: "Open",
  allowParticipantInvites: false,
  status: "Published",
  isPast: false,
  hasPendingInvite: false,
  myStatus: "Joined",
  permissions: PERMISSIONS,
};

function post(overrides: Partial<EventPost> = {}): EventPost {
  return {
    identifier: "p1",
    authorIdentifier: "me",
    authorNickName: "jag",
    body: "Vi ses vid parkeringen",
    isPinned: false,
    createdAt: "2026-11-01T10:00:00Z",
    isMine: true,
    canEdit: true,
    canDelete: true,
    ...overrides,
  };
}

function board(posts: EventPost[]): EventBoard {
  return { pinned: [], posts, nextCursor: null, lastReadPostAt: "2026-11-01T11:00:00Z", muted: false };
}

const SIGNED_IN: SeededAtom[] = [[userAtom, { id: "u1", email: "a@b.se", username: "jag" }]];

async function show(posts: EventPost[] = [post()]) {
  mockGetEvent.mockResolvedValue(EVENT);
  mockGetPosts.mockResolvedValue(board(posts));
  await renderWithProviders(<EventBoardScreen />, { initialAtoms: SIGNED_IN });
  await screen.findByTestId("event-board-posts");
}

async function startEditing() {
  await user.press(screen.getByRole("button", { name: "Val för inlägget" }));
  await screen.findByText("Redigera");
  await user.press(screen.getByText("Redigera"));
  await screen.findByTestId("event-post-editing");
}

describe("EventBoardScreen", () => {
  it("keeps the way back on the error screen of a board that failed to load", async () => {
    mockGetEvent.mockResolvedValue(EVENT);
    // keep-comment: a 403 is not retried, so the error shows at once
    mockGetPosts.mockRejectedValue(new ApiError("HTTP error: getEventPosts: 403", 403));
    await renderWithProviders(<EventBoardScreen />, { initialAtoms: SIGNED_IN });

    await screen.findByText("Försök igen");
    expect(screen.getByTestId("back-button")).toBeOnTheScreen();
  });

  it("sends a post and clears the draft", async () => {
    mockCreatePost.mockResolvedValue(post({ identifier: "p2", body: "Hej" }));
    await show([]);

    await user.type(screen.getByLabelText("Skriv till deltagarna…"), "Hej");
    await user.press(screen.getByRole("button", { name: "Skicka" }));
    await waitFor(() => expect(mockCreatePost).toHaveBeenCalled());

    expect(mockCreatePost).toHaveBeenCalledWith("e1", "Hej", expect.any(String));
    await waitFor(() => expect(screen.getByTestId("event-post-input").props.value).toBe(""));
  });

  it("edits one's own post in the write box and leaves edit mode when saved", async () => {
    mockUpdatePost.mockResolvedValue(post({ body: "Vi ses vid stugan" }));
    await show();
    await startEditing();

    expect(screen.getByTestId("event-post-input").props.value).toBe("Vi ses vid parkeringen");
    await user.paste(screen.getByLabelText("Skriv till deltagarna…"), "Vi ses vid stugan");
    await user.press(screen.getByRole("button", { name: "Spara" }));
    await waitFor(() => expect(mockUpdatePost).toHaveBeenCalled());

    expect(mockUpdatePost).toHaveBeenCalledWith("p1", "Vi ses vid stugan");
    expect(mockCreatePost).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByTestId("event-post-editing")).not.toBeOnTheScreen());
  });

  it("keeps an unsent draft apart from the edit", async () => {
    await show();
    await user.type(screen.getByLabelText("Skriv till deltagarna…"), "Halvfärdigt");
    await startEditing();

    await user.press(screen.getByRole("button", { name: "Avbryt" }));
    await waitFor(() => expect(screen.queryByTestId("event-post-editing")).not.toBeOnTheScreen());

    expect(screen.getByTestId("event-post-input").props.value).toBe("Halvfärdigt");
  });

  it("keeps the edited text when saving fails for another reason", async () => {
    mockUpdatePost.mockRejectedValue(new ApiError("HTTP error: updateEventPost: 500", 500));
    await show();
    await startEditing();

    await user.paste(screen.getByLabelText("Skriv till deltagarna…"), "Ny text");
    await user.press(screen.getByRole("button", { name: "Spara" }));
    await waitFor(() => expect(mockUpdatePost).toHaveBeenCalled());
    await settle();

    expect(screen.getByTestId("event-post-editing")).toBeOnTheScreen();
    expect(screen.getByTestId("event-post-input").props.value).toBe("Ny text");
  });

  it("ends the edit when the post is gone", async () => {
    mockUpdatePost.mockRejectedValue(new ApiError("HTTP error: updateEventPost: 404", 404, "post_gone"));
    await show();
    await startEditing();

    await user.type(screen.getByLabelText("Skriv till deltagarna…"), "Ny text");
    await user.press(screen.getByRole("button", { name: "Spara" }));

    await waitFor(() => expect(screen.queryByTestId("event-post-editing")).not.toBeOnTheScreen());
  });

  it("labels the pinned box and scrolls to the pinned post when it is pressed", async () => {
    const scrollToIndex = jest.spyOn(FlatList.prototype, "scrollToIndex").mockImplementation(() => undefined);
    const pinnedPost = post({
      identifier: "p2",
      body: "Samling 07.45",
      isPinned: true,
      createdAt: "2026-11-01T09:00:00Z",
    });
    mockGetEvent.mockResolvedValue(EVENT);
    mockGetPosts.mockResolvedValue({ ...board([pinnedPost, post()]), pinned: [pinnedPost] });
    await renderWithProviders(<EventBoardScreen />, {
      initialAtoms: [[userAtom, { id: "u1", email: "a@b.se", username: "jag" }]],
    });
    await screen.findByTestId("event-board-pins-toggle");
    await user.press(screen.getByRole("button", { name: "Visa fästa inlägg (1)" }));
    await screen.findByTestId("event-pinned-p2");

    expect(screen.getByTestId("event-board-pinned")).toHaveTextContent(/Fäst/);
    await user.press(screen.getByRole("button", { name: "jag: Samling 07.45" }));
    await waitFor(() => expect(scrollToIndex).toHaveBeenCalled());

    expect(scrollToIndex).toHaveBeenCalledWith({ index: 1, viewPosition: 0.5 });
    scrollToIndex.mockRestore();
  });

  it("keeps the pinned box closed behind a counted pin until the pin is pressed, and closes it again", async () => {
    const pinnedPost = post({ identifier: "p2", body: "Samling 07.45", isPinned: true });
    mockGetEvent.mockResolvedValue(EVENT);
    mockGetPosts.mockResolvedValue({ ...board([pinnedPost, post()]), pinned: [pinnedPost] });
    await renderWithProviders(<EventBoardScreen />, {
      initialAtoms: [[userAtom, { id: "u1", email: "a@b.se", username: "jag" }]],
    });
    await screen.findByTestId("event-board-pins-toggle");

    const toggle = screen.getByTestId("event-board-pins-toggle");
    expect(screen.queryByTestId("event-board-pinned")).not.toBeOnTheScreen();
    expect(toggle.props.accessibilityLabel).toBe("Visa fästa inlägg (1)");

    await user.press(toggle);
    await screen.findByTestId("event-board-pinned");
    expect(screen.getByTestId("event-board-pinned")).toHaveTextContent(/Samling 07.45/);

    await user.press(screen.getByRole("button", { name: "Dölj fästa inlägg" }));
    await waitFor(() => expect(screen.queryByTestId("event-board-pinned")).not.toBeOnTheScreen());
  });

  it("shows no pin in the top bar when nothing is pinned", async () => {
    await show([post()]);

    expect(screen.queryByTestId("event-board-pins-toggle")).not.toBeOnTheScreen();
  });

  it("loads older pages until a pressed pin that is not loaded yet appears", async () => {
    const scrollToIndex = jest.spyOn(FlatList.prototype, "scrollToIndex").mockImplementation(() => undefined);
    const oldPin = post({ identifier: "old", body: "Gammal info", isPinned: true, createdAt: "2026-10-30T09:00:00Z" });
    mockGetEvent.mockResolvedValue(EVENT);
    mockGetPosts
      .mockResolvedValueOnce({ ...board([post()]), pinned: [oldPin], nextCursor: "c1" })
      .mockResolvedValueOnce({ ...board([oldPin]), pinned: [oldPin] });
    await renderWithProviders(<EventBoardScreen />, {
      initialAtoms: [[userAtom, { id: "u1", email: "a@b.se", username: "jag" }]],
    });
    await screen.findByTestId("event-board-pins-toggle");
    await user.press(screen.getByRole("button", { name: "Visa fästa inlägg (1)" }));
    await screen.findByTestId("event-pinned-old");

    await user.press(screen.getByRole("button", { name: "jag: Gammal info" }));
    await waitFor(() => expect(scrollToIndex).toHaveBeenCalled());

    expect(mockGetPosts).toHaveBeenCalledTimes(2);
    expect(scrollToIndex).toHaveBeenCalledWith({ index: 1, viewPosition: 0.5 });
    scrollToIndex.mockRestore();
  });

  it("offers no edit on someone else's post", async () => {
    await show([post({ isMine: false, canEdit: false, canDelete: false, authorIdentifier: "u2" })]);

    await user.press(screen.getByRole("button", { name: "Val för inlägget" }));
    await screen.findByText("Rapportera");

    expect(screen.queryByText("Redigera")).not.toBeOnTheScreen();
  });
});
