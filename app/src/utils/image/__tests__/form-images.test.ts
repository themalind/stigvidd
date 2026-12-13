// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { FormImage, imageEdit, newImageUris, storedFormImages } from "@/utils/image/form-images";

const STORED = [
  { identifier: "a", imageUrl: "https://media.test/a.jpg" },
  { identifier: "b", imageUrl: "https://media.test/b.jpg" },
];

it("turns stored photos into form images that keep their identifier", () => {
  expect(storedFormImages(STORED)).toEqual([
    { kind: "stored", identifier: "a", uri: "https://media.test/a.jpg" },
    { kind: "stored", identifier: "b", uri: "https://media.test/b.jpg" },
  ]);
  expect(storedFormImages(undefined)).toEqual([]);
});

it("lists only the newly picked photos as uploads", () => {
  const images: FormImage[] = [
    { kind: "stored", identifier: "a", uri: "https://media.test/a.jpg" },
    { kind: "new", localId: 0, uri: "file:///cache/new.jpg" },
  ];

  expect(newImageUris(images)).toEqual(["file:///cache/new.jpg"]);
});

it("sends as removed only the stored photos the form no longer holds", () => {
  const images: FormImage[] = [
    { kind: "stored", identifier: "b", uri: "https://media.test/b.jpg" },
    { kind: "new", localId: 0, uri: "file:///cache/new.jpg" },
  ];

  expect(imageEdit(STORED, images)).toEqual({
    removedImageIdentifiers: ["a"],
    newImageUris: ["file:///cache/new.jpg"],
  });
});
