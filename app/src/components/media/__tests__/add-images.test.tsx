// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { mediaPermission, pickedAssets } from "@/test/image-picker";
import { snackbarAtom } from "@/atoms/snackbar-atoms";
import AddImages from "@/components/media/add-images";
import type { FormImage } from "@/utils/image/form-images";
import { renderWithProviders } from "@/test/render";
import { resizeImage } from "@/utils/image/resize-image";
import { screen, userEvent } from "@testing-library/react-native";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";

const user = userEvent.setup();

// keep-comment: the picker dialog and the resizer are the platform's; the component owns what it does with their answers
jest.mock("expo-image-picker");
jest.mock("@/utils/image/resize-image");

const requestPermission = jest.mocked(ImagePicker.requestMediaLibraryPermissionsAsync);
const launchLibrary = jest.mocked(ImagePicker.launchImageLibraryAsync);
const resize = jest.mocked(resizeImage);

const onChange = jest.fn();

function Form() {
  const [images, setImages] = useState<FormImage[]>([]);
  return (
    <AddImages
      images={images}
      onChange={(next) => {
        onChange(next);
        setImages(next);
      }}
      max={2}
      emptyHint="Lägg till två"
      pickErrorText="Bilden gick inte att välja"
    />
  );
}

beforeEach(() => {
  requestPermission.mockResolvedValue(mediaPermission(true));
  resize.mockImplementation(async (uri: string) => uri);
});

async function pressAdd() {
  await user.press(screen.getByRole("button", { name: /^Lägg till/ }));
}

it("shows the hint it is given", async () => {
  await renderWithProviders(<Form />);

  expect(screen.getByText("Lägg till två")).toBeOnTheScreen();
});

it("lets the library pick no more than the max it is given", async () => {
  await renderWithProviders(<Form />);
  launchLibrary.mockResolvedValueOnce(pickedAssets({ uri: "file:///dcim/ett.jpg" }));

  await pressAdd();

  expect(launchLibrary).toHaveBeenCalledWith(expect.objectContaining({ selectionLimit: 2 }));
  expect(onChange).toHaveBeenLastCalledWith([expect.objectContaining({ kind: "new", uri: "file:///dcim/ett.jpg" })]);
});

it("stops offering the picker at the max it is given", async () => {
  await renderWithProviders(<Form />);
  launchLibrary.mockResolvedValueOnce(pickedAssets({ uri: "file:///dcim/ett.jpg" }, { uri: "file:///dcim/tva.jpg" }));

  await pressAdd();

  expect(screen.queryByTestId("image-strip-add")).not.toBeOnTheScreen();
  expect(screen.getByTestId("image-strip-count")).toHaveTextContent("2/2");
});

it("shows the error text it is given when the picker fails", async () => {
  const { store } = await renderWithProviders(<Form />);
  launchLibrary.mockRejectedValueOnce(new Error("no library"));

  await pressAdd();

  expect(store.get(snackbarAtom)).toMatchObject({ visible: true, message: "Bilden gick inte att välja" });
});
