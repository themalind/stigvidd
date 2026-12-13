// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { deferred } from "@/test/deferred";
import { trailObstacle } from "@/test/fixtures/trail";
import { getObstacleIssueTypes, updateTrailObstacle } from "@/api/trail-obstacles";
import { setPlatform } from "@/test/platform";
import { snackbarAtom } from "@/atoms/snackbar-atoms";
import type { TrailObstacleImage } from "@/data/types";
import TrailObstacleUpdateForm from "@/components/trail/obstacle/trail-obstacle-update-form";
import { drainTimers, settle } from "@/test/flush";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent, waitFor } from "@testing-library/react-native";

const user = userEvent.setup();

const mockUpdate = jest.mocked(updateTrailObstacle);
const mockIssueTypes = jest.mocked(getObstacleIssueTypes);

jest.mock("@/api/trail-obstacles");

const OBSTACLE_ID = "f1b0a9c7-6d55-4f2a-9c0b-3e7d8a1b2c34";
const TRAIL_ID = "6c2d9e10-4b3a-4f8e-8a7d-2b1c0d9e8f77";
const DESCRIPTION = "Ett träd ligger över spången vid bäcken";

const PHOTO: TrailObstacleImage = { identifier: "img-1", imageUrl: "https://media.test/obstacles/a.jpg" };
const NO_CHANGE_TO_PHOTOS = { removedImageIdentifiers: [], newImageUris: [] };

const onDismiss = jest.fn();

async function show(
  props: {
    visible?: boolean;
    initialDescription?: string;
    initialIssueType?: string;
    initialImages?: TrailObstacleImage[];
  } = {},
) {
  const rendered = await renderWithProviders(
    <TrailObstacleUpdateForm
      obstacleIdentifier={OBSTACLE_ID}
      trailIdentifier={TRAIL_ID}
      initialDescription={props.initialDescription ?? DESCRIPTION}
      initialIssueType={props.initialIssueType ?? "FallenTree"}
      initialImages={props.initialImages}
      visible={props.visible ?? true}
      onDismiss={onDismiss}
    />,
  );
  // The category list is a query of its own, and the picker only appears once it lands.
  await drainTimers();
  return rendered;
}

async function write(text: string) {
  await user.paste(screen.getByLabelText("Beskrivning"), text);
}

async function save() {
  await user.press(screen.getByRole("button", { name: "Spara" }));
}

async function pickCategory(label: string) {
  await user.press(screen.getByText("Nedfallet träd"));
  await user.press(screen.getByText(label));
}

beforeEach(() => {
  mockUpdate.mockResolvedValue(null);
  mockIssueTypes.mockResolvedValue(["FallenTree", "Mud", "Other"]);
});

function form(props: { visible: boolean; initialDescription: string; initialImages?: TrailObstacleImage[] }) {
  return (
    <TrailObstacleUpdateForm
      obstacleIdentifier={OBSTACLE_ID}
      trailIdentifier={TRAIL_ID}
      initialDescription={props.initialDescription}
      initialIssueType="FallenTree"
      initialImages={props.initialImages}
      visible={props.visible}
      onDismiss={onDismiss}
    />
  );
}

// keep-comment: the item stays mounted after a save, so a stale form would put back the old text on the next save
it("opens on the saved text after an earlier edit, not on what it first mounted with", async () => {
  const { rerender } = await renderWithProviders(form({ visible: false, initialDescription: DESCRIPTION }));
  await rerender(form({ visible: false, initialDescription: "Två granar ligger över spången" }));

  await rerender(form({ visible: true, initialDescription: "Två granar ligger över spången" }));

  expect(screen.getByTestId("obstacle-description").props.value).toBe("Två granar ligger över spången");
});

it("keeps what is being typed when the report is refetched while the form is open", async () => {
  const { rerender } = await renderWithProviders(form({ visible: true, initialDescription: DESCRIPTION }));
  await write("Mitt eget tillägg om spången");

  await rerender(form({ visible: true, initialDescription: "Någon annans nya text om spången" }));
  await settle();

  expect(screen.getByTestId("obstacle-description").props.value).toBe("Mitt eget tillägg om spången");
});

// keep-comment: the form never showed a photo added by a refetch, so saving must not send it as removed
it("leaves alone a photo that a refetch added while the form was open", async () => {
  const added: TrailObstacleImage = { identifier: "img-2", imageUrl: "https://media.test/obstacles/b.jpg" };
  const { rerender } = await renderWithProviders(
    form({ visible: true, initialDescription: DESCRIPTION, initialImages: [PHOTO] }),
  );

  await rerender(form({ visible: true, initialDescription: DESCRIPTION, initialImages: [PHOTO, added] }));
  await settle();
  await save();
  await waitFor(() => expect(mockUpdate).toHaveBeenCalled());

  expect(mockUpdate).toHaveBeenCalledWith(OBSTACLE_ID, {
    description: DESCRIPTION,
    issueType: "FallenTree",
    ...NO_CHANGE_TO_PHOTOS,
  });
});

it("opens on what the report says today, rather than an empty form", async () => {
  await show();

  expect(screen.getByText("Redigera hinder")).toBeOnTheScreen();
  expect(screen.getByTestId("obstacle-description").props.value).toBe(DESCRIPTION);
  expect(screen.getByText("Nedfallet träd")).toBeOnTheScreen();
});

it("stays out of the way until it is opened", async () => {
  await show({ visible: false });

  expect(screen.queryByText("Redigera hinder")).not.toBeOnTheScreen();
});

it("closes without saving when the close icon is pressed", async () => {
  await show();

  await user.press(screen.getByRole("button", { name: "Stäng" }));

  expect(onDismiss).toHaveBeenCalled();
  expect(mockUpdate).not.toHaveBeenCalled();
});

it("saves the edited description against the obstacle it was opened on", async () => {
  await show();

  await write("Trädet är bortsågat men spången är trasig");
  await save();

  expect(mockUpdate).toHaveBeenCalledWith(OBSTACLE_ID, {
    description: "Trädet är bortsågat men spången är trasig",
    issueType: "FallenTree",
    ...NO_CHANGE_TO_PHOTOS,
  });
});

// keep-comment: a form reopened before the refetch lands reads the cache, and would put the old text back
it("writes the saved edit into the trail's cached obstacles before the refetch lands", async () => {
  const { queryClient } = await show();
  const other = { identifier: "other", description: "Lera vid bron", issueType: "Mud" };
  // keep-comment: no screen observes the entry here, and the test client would collect it at once
  queryClient.setQueryDefaults(["obstacles"], { gcTime: Infinity });
  queryClient.setQueryData(
    ["obstacles", TRAIL_ID, undefined],
    [{ identifier: OBSTACLE_ID, description: DESCRIPTION, issueType: "FallenTree" }, other],
  );

  await write("Trädet är bortsågat men spången är trasig");
  await save();

  expect(queryClient.getQueryData(["obstacles", TRAIL_ID, undefined])).toEqual([
    { identifier: OBSTACLE_ID, description: "Trädet är bortsågat men spången är trasig", issueType: "FallenTree" },
    other,
  ]);
});

it("saves the category the reporter picked instead of the one it opened with", async () => {
  // Android renders pickable rows; iOS a native wheel no query can reach.
  setPlatform("android");
  await show();

  await pickCategory("Lerigt");
  await save();

  expect(mockUpdate).toHaveBeenCalledWith(OBSTACLE_ID, {
    description: DESCRIPTION,
    issueType: "Mud",
    ...NO_CHANGE_TO_PHOTOS,
  });
});

// A one-word report helps nobody, and fifteen characters is the backend validator's limit.
it("refuses a description that is too short, and sends nothing", async () => {
  await show();

  await write("Trasig");
  await save();

  expect(screen.getByText("Beskrivning för kort minst 15 tecken")).toBeOnTheScreen();
  expect(mockUpdate).not.toHaveBeenCalled();
});

it("refuses an emptied description when there is no photo", async () => {
  await show();

  await write("");
  await save();

  expect(screen.getByText("Skriv en beskrivning eller lägg till en bild")).toBeOnTheScreen();
  expect(mockUpdate).not.toHaveBeenCalled();
});

it("lets a photo-only obstacle be saved without text", async () => {
  await show({ initialDescription: "", initialImages: [PHOTO] });

  await save();
  await waitFor(() => expect(mockUpdate).toHaveBeenCalled());

  expect(mockUpdate).toHaveBeenCalledWith(OBSTACLE_ID, {
    description: "",
    issueType: "FallenTree",
    ...NO_CHANGE_TO_PHOTOS,
  });
});

it("lets the text be cleared when a photo stays", async () => {
  await show({ initialImages: [PHOTO] });

  await write("");
  await save();
  await waitFor(() => expect(mockUpdate).toHaveBeenCalled());

  expect(mockUpdate).toHaveBeenCalledWith(OBSTACLE_ID, {
    description: "",
    issueType: "FallenTree",
    ...NO_CHANGE_TO_PHOTOS,
  });
});

it("opens with the obstacle's photos and sends the one taken away", async () => {
  await show({ initialImages: [PHOTO] });

  await user.press(screen.getByRole("button", { name: "Ta bort bild 1 av 1" }));
  await save();
  await waitFor(() => expect(mockUpdate).toHaveBeenCalled());

  expect(mockUpdate).toHaveBeenCalledWith(OBSTACLE_ID, {
    description: DESCRIPTION,
    issueType: "FallenTree",
    removedImageIdentifiers: ["img-1"],
    newImageUris: [],
  });
});

it("refuses to take away the only photo of an obstacle without text", async () => {
  await show({ initialDescription: "", initialImages: [PHOTO] });

  await user.press(screen.getByRole("button", { name: "Ta bort bild 1 av 1" }));
  await save();

  expect(screen.getByText("Skriv en beskrivning eller lägg till en bild")).toBeOnTheScreen();
  expect(mockUpdate).not.toHaveBeenCalled();
});

// keep-comment: the photo route answers with the saved obstacle, whose new photos only the server has urls for
it("caches the obstacle the server answered with", async () => {
  const saved = trailObstacle({ identifier: OBSTACLE_ID, description: DESCRIPTION, images: [] });
  mockUpdate.mockResolvedValue(saved);
  const { queryClient } = await show({ initialImages: [PHOTO] });
  // keep-comment: no screen observes the entry here, and the test client would collect it at once
  queryClient.setQueryDefaults(["obstacles"], { gcTime: Infinity });
  queryClient.setQueryData(
    ["obstacles", TRAIL_ID, undefined],
    [{ identifier: OBSTACLE_ID, description: DESCRIPTION, issueType: "FallenTree", images: [PHOTO] }],
  );

  await user.press(screen.getByRole("button", { name: "Ta bort bild 1 av 1" }));
  await save();
  await waitFor(() => expect(onDismiss).toHaveBeenCalled());

  expect(queryClient.getQueryData(["obstacles", TRAIL_ID, undefined])).toEqual([saved]);
});

it("still refuses a too short text on a photo-only obstacle", async () => {
  await show({ initialDescription: "", initialImages: [PHOTO] });

  await write("Kort");
  await save();

  expect(screen.getByText("Beskrivning för kort minst 15 tecken")).toBeOnTheScreen();
  expect(mockUpdate).not.toHaveBeenCalled();
});

// The column is 500 characters wide; the field stops before the validator has to.
it("stops the description at the length the backend accepts", async () => {
  await show();

  expect(screen.getByTestId("obstacle-description").props.maxLength).toBe(500);
});

it("closes and says so once the change is saved", async () => {
  const { store } = await show();

  await write("Trädet är bortsågat men spången är trasig");
  await save();
  await waitFor(() => expect(onDismiss).toHaveBeenCalled());
  expect(store.get(snackbarAtom)).toMatchObject({ visible: true, type: "success", message: "Uppdaterat!" });
});

// Closing on a failure would throw away what the reporter just wrote.
it("keeps the form open and says so when saving fails", async () => {
  mockUpdate.mockRejectedValue(new Error("500"));
  const { store } = await show();

  await write("Trädet är bortsågat men spången är trasig");
  await save();
  await waitFor(() => expect(store.get(snackbarAtom).visible).toBeTruthy());

  expect(store.get(snackbarAtom)).toMatchObject({ type: "error", message: "Något gick fel, försök igen senare" });
  expect(onDismiss).not.toHaveBeenCalled();
  expect(screen.getByText("Redigera hinder")).toBeOnTheScreen();
});

// A second press would send the same edit twice.
it("says it is saving, and takes no second press, while the save is on its way", async () => {
  const response = deferred<null>();
  mockUpdate.mockReturnValue(response.promise);
  await show();

  await write("Trädet är bortsågat men spången är trasig");
  await save();

  await user.press(screen.getByRole("button", { name: "Sparar..." }));
  expect(mockUpdate).toHaveBeenCalledTimes(1);

  response.resolve(null);
  await settle();
});

it("shows no category picker before the categories have arrived", async () => {
  mockIssueTypes.mockReturnValue(new Promise(() => {}));
  await show();

  expect(screen.getByText("Välj en kategori")).toBeOnTheScreen();
  expect(screen.queryByText("Nedfallet träd")).not.toBeOnTheScreen();
  expect(screen.getByTestId("obstacle-update-submit")).toBeOnTheScreen();
});

// issueTypes?.length puts the number 0 in the tree, and a raw string under a View is a red box
// on a device; the test renderer throws on it the same way.
it("renders no stray zero when the category list comes back empty", async () => {
  mockIssueTypes.mockResolvedValue([]);
  await show();
  await settle();

  expect(screen.getByTestId("obstacle-update-submit")).toBeOnTheScreen();
});
