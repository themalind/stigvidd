// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { snackbarAtom } from "@/atoms/snackbar-atoms";
import AddImages from "@/components/media/add-images";
import type { FormImage } from "@/utils/image/form-images";
import { settle } from "@/test/flush";
import { renderWithProviders } from "@/test/render";
import { resizeImage } from "@/utils/image/resize-image";
import { fireEvent, screen } from "@testing-library/react-native";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";

// keep-comment: the picker dialog and the resizer are the platform's; the component owns what it does with their answers
jest.mock("expo-image-picker", () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));
jest.mock("@/utils/image/resize-image", () => ({ resizeImage: jest.fn() }));

const requestPermission = ImagePicker.requestMediaLibraryPermissionsAsync as jest.Mock;
const launchLibrary = ImagePicker.launchImageLibraryAsync as jest.Mock;
const resize = resizeImage as jest.Mock;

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
  jest.clearAllMocks();
  requestPermission.mockResolvedValue({ granted: true });
  resize.mockImplementation(async (uri: string) => uri);
});

async function pressAdd() {
  await fireEvent.press(screen.queryByTestId("image-strip-add") ?? screen.getByTestId("image-strip-empty"));
  await settle();
}

it("shows the hint it is given", async () => {
  await renderWithProviders(<Form />);

  expect(screen.getByText("Lägg till två")).toBeTruthy();
});

it("lets the library pick no more than the max it is given", async () => {
  await renderWithProviders(<Form />);
  launchLibrary.mockResolvedValueOnce({ canceled: false, assets: [{ uri: "file:///dcim/ett.jpg" }] });

  await pressAdd();

  expect(launchLibrary).toHaveBeenCalledWith(expect.objectContaining({ selectionLimit: 2 }));
  expect(onChange).toHaveBeenLastCalledWith([expect.objectContaining({ kind: "new", uri: "file:///dcim/ett.jpg" })]);
});

it("stops offering the picker at the max it is given", async () => {
  await renderWithProviders(<Form />);
  launchLibrary.mockResolvedValueOnce({
    canceled: false,
    assets: [{ uri: "file:///dcim/ett.jpg" }, { uri: "file:///dcim/tva.jpg" }],
  });

  await pressAdd();

  expect(screen.queryByTestId("image-strip-add")).toBeNull();
  expect(screen.getByTestId("image-strip-count")).toHaveTextContent("2/2");
});

it("shows the error text it is given when the picker fails", async () => {
  const { store } = await renderWithProviders(<Form />);
  launchLibrary.mockRejectedValueOnce(new Error("no library"));

  await pressAdd();

  expect(store.get(snackbarAtom)).toMatchObject({ visible: true, message: "Bilden gick inte att välja" });
});
