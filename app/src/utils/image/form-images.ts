// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

// keep-comment: localId tells apart two picks of the same photo, which share a uri
export type FormImage =
  { kind: "stored"; identifier: string; uri: string } | { kind: "new"; localId: number; uri: string };

interface StoredImage {
  identifier: string;
  imageUrl: string;
}

export interface ImageEdit {
  removedImageIdentifiers: string[];
  newImageUris: string[];
}

export function storedFormImages(stored: StoredImage[] | undefined): FormImage[] {
  return (stored ?? []).map((image) => ({ kind: "stored", identifier: image.identifier, uri: image.imageUrl }));
}

export function newImageUris(images: FormImage[]): string[] {
  return images.flatMap((image) => (image.kind === "new" ? [image.uri] : []));
}

export function imageEdit(stored: StoredImage[] | undefined, images: FormImage[]): ImageEdit {
  const kept = new Set(images.flatMap((image) => (image.kind === "stored" ? [image.identifier] : [])));

  return {
    removedImageIdentifiers: (stored ?? [])
      .map((image) => image.identifier)
      .filter((identifier) => !kept.has(identifier)),
    newImageUris: newImageUris(images),
  };
}
