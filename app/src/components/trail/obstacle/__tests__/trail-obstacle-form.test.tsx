// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { settle } from "@/test/flush";
import { permission, position } from "@/test/location";
import { pickImages } from "@/utils/image/pick-images";
import { getCurrentPositionAsync, getForegroundPermissionsAsync, getLastKnownPositionAsync } from "expo-location";
import { getCoordinatesByTrailIdentifier } from "@/api/trails";
import { createTrailObstacle, getObstacleIssueTypes } from "@/api/trail-obstacles";
import TrailObstacleForm from "@/components/trail/obstacle/trail-obstacle-form";
import { renderWithProviders } from "@/test/render";
import { fireEvent, screen, userEvent, waitFor } from "@testing-library/react-native";

const user = userEvent.setup();

const mockCreate = jest.mocked(createTrailObstacle);
const mockIssueTypes = jest.mocked(getObstacleIssueTypes);
const mockCoordinates = jest.mocked(getCoordinatesByTrailIdentifier);
const mockGetPermissions = jest.mocked(getForegroundPermissionsAsync);
const mockLastKnown = jest.mocked(getLastKnownPositionAsync);
const mockCurrentPosition = jest.mocked(getCurrentPositionAsync);
const mockOpenSettings = jest.fn();

jest.mock("@/api/trail-obstacles");

jest.mock("@/api/trails");

jest.mock("expo-location");

jest.mock("expo-linking", () => ({
  openSettings: () => mockOpenSettings(),
}));

const mockPickImages = jest.mocked(pickImages);
jest.mock("@/utils/image/pick-images");

// keep-comment: ON_TRAIL is a few metres off the trail and OFF_TRAIL far away, either side of isNearTrail's 500 m.
const TRAIL = [
  { latitude: 57.72, longitude: 12.94 },
  { latitude: 57.73, longitude: 12.95 },
];
const ON_TRAIL = { latitude: 57.7201, longitude: 12.9401 };
const OFF_TRAIL = { latitude: 59.33, longitude: 18.06 };

const onDismiss = jest.fn();
const DESCRIPTION = "Ett nedfallet träd spärrar stigen helt";

function show() {
  return renderWithProviders(<TrailObstacleForm trailIdentifier="trail-1" visible onDismiss={onDismiss} />);
}

// keep-comment: the location switch needs the trail geometry, which is a second query resolving after the first flush.
async function showLoaded() {
  const rendered = await show();
  await waitFor(() => expect(mockCoordinates).toHaveBeenCalled());
  await settle();
  await settle();
  return rendered;
}

// keep-comment: every interaction is flushed before the next: a queried element carries the closure of its own
// keep-comment: render, so a switch pressed before the re-render commits still sees the geometry as unloaded.
async function fillDescription(text = DESCRIPTION) {
  await user.paste(screen.getByLabelText("Beskrivning"), text);
}

async function toggleLocationOn() {
  await fireEvent(screen.getByTestId("obstacle-location-switch"), "valueChange", true);
}

async function submit() {
  await user.press(screen.getByRole("button", { name: "Skicka" }));
}

beforeEach(() => {
  mockCreate.mockResolvedValue({ success: true });
  mockIssueTypes.mockResolvedValue(["Other", "FallenTree"]);
  mockCoordinates.mockResolvedValue({ coordinates: JSON.stringify(TRAIL) });
  mockGetPermissions.mockResolvedValue(permission({ granted: true }));
  mockLastKnown.mockResolvedValue(position(ON_TRAIL.latitude, ON_TRAIL.longitude));
  mockCurrentPosition.mockResolvedValue(position(ON_TRAIL.latitude, ON_TRAIL.longitude));
});

it("reports the obstacle the form describes", async () => {
  await showLoaded();

  await fillDescription();
  await submit();

  expect(mockCreate).toHaveBeenCalledWith({
    trailIdentifier: "trail-1",
    description: DESCRIPTION,
    issueType: "Other",
    incidentLatitude: null,
    incidentLongitude: null,
    clientRequestId: expect.any(String),
    imageUris: [],
  });
  await waitFor(() => expect(onDismiss).toHaveBeenCalled());
});

async function addPhotos(uris: string[]) {
  mockPickImages.mockResolvedValueOnce(uris);
  await user.press(screen.getByRole("button", { name: "Lägg till bilder" }));
}

it("reports an obstacle with only a photo", async () => {
  await showLoaded();

  await addPhotos(["file:///cache/tree.jpg"]);
  await submit();

  expect(mockCreate).toHaveBeenCalledWith(
    expect.objectContaining({ description: "", imageUris: ["file:///cache/tree.jpg"] }),
  );
});

it("clears the text-or-photo error once a photo is added", async () => {
  await showLoaded();
  await submit();
  await expect(screen.findByText("Skriv en beskrivning eller lägg till en bild")).resolves.toBeTruthy();

  await addPhotos(["file:///cache/tree.jpg"]);

  expect(screen.queryByText("Skriv en beskrivning eller lägg till en bild")).not.toBeOnTheScreen();
});

it("asks the picker for no more photos than an obstacle can hold", async () => {
  await showLoaded();

  await addPhotos(["file:///cache/tree.jpg"]);

  expect(mockPickImages).toHaveBeenCalledWith({ limit: 3 });
});

it("sends text and photos together", async () => {
  await showLoaded();

  await fillDescription();
  await addPhotos(["file:///cache/a.jpg", "file:///cache/b.jpg"]);
  await submit();

  expect(mockCreate).toHaveBeenCalledWith(
    expect.objectContaining({ description: DESCRIPTION, imageUris: ["file:///cache/a.jpg", "file:///cache/b.jpg"] }),
  );
});

it("still refuses a too short text when a photo is attached", async () => {
  await showLoaded();

  await addPhotos(["file:///cache/tree.jpg"]);
  await fillDescription("Träd i vägen");
  await submit();

  await expect(screen.findByText("Beskrivning för kort minst 15 tecken")).resolves.toBeTruthy();
  expect(mockCreate).not.toHaveBeenCalled();
});

it("sends the same key when a failed report is sent again, and a new one when the text changes", async () => {
  mockCreate.mockRejectedValue(new Error("offline"));
  await showLoaded();

  await fillDescription();
  await submit();
  await submit();
  await fillDescription(`${DESCRIPTION} Och en stor gren.`);
  await submit();

  const [first, retry, edited] = mockCreate.mock.calls.map(([request]) => request.clientRequestId);
  expect(retry).toBe(first);
  expect(edited).not.toBe(first);
});

// keep-comment: the input is multiline, so a reporter who presses return before sending would otherwise
// keep-comment: store the blank lines and leave a gap in the card that shows the report.
it("sends the description without the blank lines around it", async () => {
  await showLoaded();

  await fillDescription(`\n  ${DESCRIPTION}\n\n\n`);
  await submit();

  expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ description: DESCRIPTION }));
});

// keep-comment: a one-word report helps nobody, and the limit is the backend validator's.
it("refuses a report with neither text nor photo, and a too short text", async () => {
  await showLoaded();

  await submit();
  await expect(screen.findByText("Skriv en beskrivning eller lägg till en bild")).resolves.toBeTruthy();
  expect(mockCreate).not.toHaveBeenCalled();

  await fillDescription("Träd i vägen");
  await submit();
  await expect(screen.findByText("Beskrivning för kort minst 15 tecken")).resolves.toBeTruthy();
  expect(mockCreate).not.toHaveBeenCalled();
});

it("attaches the position when the reporter is standing on the trail", async () => {
  await showLoaded();

  await fillDescription();
  await toggleLocationOn();

  expect(screen.getByText("📍 Plats kommer att bifogas")).toBeOnTheScreen();

  await submit();
  expect(mockCreate).toHaveBeenCalledWith(
    expect.objectContaining({ incidentLatitude: ON_TRAIL.latitude, incidentLongitude: ON_TRAIL.longitude }),
  );
});

// keep-comment: a position taken somewhere else would put the marker on a stretch of trail nobody reported.
it("refuses a position that is not on this trail, and still sends the report", async () => {
  mockLastKnown.mockResolvedValue(position(OFF_TRAIL.latitude, OFF_TRAIL.longitude));
  await showLoaded();

  await fillDescription();
  await toggleLocationOn();

  expect(screen.getByText("Du verkar inte befinna dig på leden. Platsen kan inte bifogas.")).toBeOnTheScreen();
  expect(screen.queryByText("📍 Plats kommer att bifogas")).not.toBeOnTheScreen();

  await submit();
  expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ incidentLatitude: null, incidentLongitude: null }));
});

it("says the position is too uncertain, not that the reporter is elsewhere, with a coarse fix", async () => {
  mockLastKnown.mockResolvedValue(position(OFF_TRAIL.latitude, OFF_TRAIL.longitude, { accuracy: 3000 }));
  await showLoaded();

  await toggleLocationOn();

  expect(screen.getByText(/Din plats är för osäker/)).toBeOnTheScreen();
  expect(screen.queryByText("Du verkar inte befinna dig på leden. Platsen kan inte bifogas.")).not.toBeOnTheScreen();
});

it("opens the next report without the previous report's location error", async () => {
  mockLastKnown.mockResolvedValue(position(OFF_TRAIL.latitude, OFF_TRAIL.longitude));
  await showLoaded();

  await fillDescription();
  await toggleLocationOn();
  await submit();
  await waitFor(() => expect(onDismiss).toHaveBeenCalled());

  expect(screen.queryByText("Du verkar inte befinna dig på leden. Platsen kan inte bifogas.")).not.toBeOnTheScreen();
});

it("sends the reporter to the system settings when the permission is missing", async () => {
  mockGetPermissions.mockResolvedValue(permission({ granted: false }));
  await showLoaded();

  await toggleLocationOn();

  expect(screen.getByText("Platsbehörighet saknas. Aktivera i systeminställningarna.")).toBeOnTheScreen();
  expect(mockOpenSettings).toHaveBeenCalled();
  expect(mockLastKnown).not.toHaveBeenCalled();
});

it("says so when the fix cannot be had at all", async () => {
  mockLastKnown.mockRejectedValue(new Error("no gps"));
  mockCurrentPosition.mockRejectedValue(new Error("no gps"));
  await showLoaded();

  await toggleLocationOn();

  expect(screen.getByText("Kunde inte hämta plats, försök igen.")).toBeOnTheScreen();
});

it("drops the attached position when the switch goes back off", async () => {
  await showLoaded();

  await fillDescription();
  await toggleLocationOn();
  expect(screen.getByText("📍 Plats kommer att bifogas")).toBeOnTheScreen();

  await fireEvent(screen.getByTestId("obstacle-location-switch"), "valueChange", false);

  await submit();
  expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ incidentLatitude: null, incidentLongitude: null }));
});

// keep-comment: the component is mounted on every trail detail screen, so nothing is fetched until the sheet opens.
it("fetches nothing until it is opened", async () => {
  await renderWithProviders(<TrailObstacleForm trailIdentifier="trail-1" visible={false} onDismiss={onDismiss} />);
  await settle();

  expect(mockIssueTypes).not.toHaveBeenCalled();
  expect(mockCoordinates).not.toHaveBeenCalled();
});
