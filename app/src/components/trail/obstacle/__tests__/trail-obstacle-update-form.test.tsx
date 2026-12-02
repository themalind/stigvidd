// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { snackbarAtom } from "@/atoms/snackbar-atoms";
import type { TrailObstacleImage } from "@/data/types";
import TrailObstacleUpdateForm from "@/components/trail/obstacle/trail-obstacle-update-form";
import { flushUntil, settle } from "@/test/flush";
import { renderWithProviders } from "@/test/render";
import { fireEvent, screen } from "@testing-library/react-native";
import { Platform } from "react-native";

const mockUpdate = jest.fn();
const mockIssueTypes = jest.fn();

jest.mock("@/api/trail-obstacles", () => ({
  updateTrailObstacle: (...args: unknown[]) => mockUpdate(...args),
  getObstacleIssueTypes: () => mockIssueTypes(),
}));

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
  await flushUntil(() => screen.queryByText("Nedfallet träd") ?? !(props.visible ?? true));
  return rendered;
}

async function write(text: string) {
  await fireEvent.changeText(screen.getByTestId("obstacle-description"), text);
  await settle();
}

async function save() {
  await fireEvent.press(screen.getByTestId("obstacle-update-submit"));
  await settle();
}

// Android renders pickable rows; iOS renders a native wheel no query can reach. See
// docs/notes/app-component-testing-what-layout-can-be-asserted.md.
// keep-comment: set before the render, since the compiled picker keeps the branch it first rendered
async function onAndroid(run: () => Promise<void>) {
  const original = Platform.OS;
  Platform.OS = "android";
  try {
    await run();
  } finally {
    Platform.OS = original;
  }
}

async function pickCategory(label: string) {
  await fireEvent.press(screen.getByText("Nedfallet träd"));
  await settle();
  await fireEvent.press(screen.getByText(label));
  await settle();
}

beforeEach(() => {
  jest.clearAllMocks();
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
  await settle();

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
  await flushUntil(() => mockUpdate.mock.calls.length > 0);

  expect(mockUpdate).toHaveBeenCalledWith(OBSTACLE_ID, {
    description: DESCRIPTION,
    issueType: "FallenTree",
    ...NO_CHANGE_TO_PHOTOS,
  });
});

it("opens on what the report says today, rather than an empty form", async () => {
  await show();

  expect(screen.getByText("Redigera hinder")).toBeTruthy();
  expect(screen.getByTestId("obstacle-description").props.value).toBe(DESCRIPTION);
  expect(screen.getByText("Nedfallet träd")).toBeTruthy();
});

it("stays out of the way until it is opened", async () => {
  await show({ visible: false });

  expect(screen.queryByText("Redigera hinder")).toBeNull();
});

it("closes without saving when the close icon is pressed", async () => {
  await show();

  await fireEvent.press(screen.getByTestId("icon-close"));
  await settle();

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
  await onAndroid(async () => {
    await show();

    await pickCategory("Lerigt");
    await save();
  });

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

  expect(screen.getByText("Beskrivning för kort minst 15 tecken")).toBeTruthy();
  expect(mockUpdate).not.toHaveBeenCalled();
});

it("refuses an emptied description when there is no photo", async () => {
  await show();

  await write("");
  await save();

  expect(screen.getByText("Skriv en beskrivning eller lägg till en bild")).toBeTruthy();
  expect(mockUpdate).not.toHaveBeenCalled();
});

it("lets a photo-only obstacle be saved without text", async () => {
  await show({ initialDescription: "", initialImages: [PHOTO] });

  await save();
  await flushUntil(() => mockUpdate.mock.calls.length > 0);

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
  await flushUntil(() => mockUpdate.mock.calls.length > 0);

  expect(mockUpdate).toHaveBeenCalledWith(OBSTACLE_ID, {
    description: "",
    issueType: "FallenTree",
    ...NO_CHANGE_TO_PHOTOS,
  });
});

it("opens with the obstacle's photos and sends the one taken away", async () => {
  await show({ initialImages: [PHOTO] });

  await fireEvent.press(screen.getByTestId("image-strip-remove"));
  await settle();
  await save();
  await flushUntil(() => mockUpdate.mock.calls.length > 0);

  expect(mockUpdate).toHaveBeenCalledWith(OBSTACLE_ID, {
    description: DESCRIPTION,
    issueType: "FallenTree",
    removedImageIdentifiers: ["img-1"],
    newImageUris: [],
  });
});

it("refuses to take away the only photo of an obstacle without text", async () => {
  await show({ initialDescription: "", initialImages: [PHOTO] });

  await fireEvent.press(screen.getByTestId("image-strip-remove"));
  await settle();
  await save();

  expect(screen.getByText("Skriv en beskrivning eller lägg till en bild")).toBeTruthy();
  expect(mockUpdate).not.toHaveBeenCalled();
});

// keep-comment: the photo route answers with the saved obstacle, whose new photos only the server has urls for
it("caches the obstacle the server answered with", async () => {
  const saved = { identifier: OBSTACLE_ID, description: DESCRIPTION, issueType: "FallenTree", images: [] };
  mockUpdate.mockResolvedValue(saved);
  const { queryClient } = await show({ initialImages: [PHOTO] });
  // keep-comment: no screen observes the entry here, and the test client would collect it at once
  queryClient.setQueryDefaults(["obstacles"], { gcTime: Infinity });
  queryClient.setQueryData(
    ["obstacles", TRAIL_ID, undefined],
    [{ identifier: OBSTACLE_ID, description: DESCRIPTION, issueType: "FallenTree", images: [PHOTO] }],
  );

  await fireEvent.press(screen.getByTestId("image-strip-remove"));
  await settle();
  await save();
  await flushUntil(() => onDismiss.mock.calls.length > 0);

  expect(queryClient.getQueryData(["obstacles", TRAIL_ID, undefined])).toEqual([saved]);
});

it("still refuses a too short text on a photo-only obstacle", async () => {
  await show({ initialDescription: "", initialImages: [PHOTO] });

  await write("Kort");
  await save();

  expect(screen.getByText("Beskrivning för kort minst 15 tecken")).toBeTruthy();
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
  await flushUntil(() => onDismiss.mock.calls.length > 0);

  expect(onDismiss).toHaveBeenCalled();
  expect(store.get(snackbarAtom)).toMatchObject({ visible: true, type: "success", message: "Uppdaterat!" });
});

// Closing on a failure would throw away what the reporter just wrote.
it("keeps the form open and says so when saving fails", async () => {
  mockUpdate.mockRejectedValue(new Error("500"));
  const { store } = await show();

  await write("Trädet är bortsågat men spången är trasig");
  await save();
  await flushUntil(() => store.get(snackbarAtom).visible);

  expect(store.get(snackbarAtom)).toMatchObject({ type: "error", message: "Något gick fel, försök igen senare" });
  expect(onDismiss).not.toHaveBeenCalled();
  expect(screen.getByText("Redigera hinder")).toBeTruthy();
});

// A second press would send the same edit twice.
it("says it is saving, and takes no second press, while the save is on its way", async () => {
  let release: (value: null) => void = () => {};
  mockUpdate.mockReturnValue(new Promise<null>((resolve) => (release = resolve)));
  await show();

  await write("Trädet är bortsågat men spången är trasig");
  await save();

  expect(screen.getByText("Sparar...")).toBeTruthy();
  await save();
  expect(mockUpdate).toHaveBeenCalledTimes(1);

  release(null);
  await settle();
});

it("shows no category picker before the categories have arrived", async () => {
  mockIssueTypes.mockReturnValue(new Promise(() => {}));
  await show();

  expect(screen.getByText("Välj en kategori")).toBeTruthy();
  expect(screen.queryByText("Nedfallet träd")).toBeNull();
  expect(screen.getByTestId("obstacle-update-submit")).toBeTruthy();
});

// issueTypes?.length puts the number 0 in the tree, and a raw string under a View is a red box
// on a device; the test renderer throws on it the same way.
it("renders no stray zero when the category list comes back empty", async () => {
  mockIssueTypes.mockResolvedValue([]);
  await show();
  await settle();

  expect(screen.getByTestId("obstacle-update-submit")).toBeTruthy();
});
