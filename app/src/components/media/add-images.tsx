// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { showErrorAtom } from "@/atoms/snackbar-atoms";
import ImageStrip from "@/components/media/image-strip";
import { pickImages } from "@/utils/image/pick-images";
import { useSetAtom } from "jotai";
import { useRef } from "react";

// keep-comment: localId tells apart two picks of the same photo, which share a uri
export type FormImage =
  { kind: "stored"; identifier: string; uri: string } | { kind: "new"; localId: number; uri: string };

interface Props {
  images: FormImage[];
  onChange: (images: FormImage[]) => void;
  max: number;
  emptyHint: string;
  pickErrorText: string;
}

function imageKey(image: FormImage) {
  return image.kind === "stored" ? image.identifier : `new-${image.localId}`;
}

export default function AddImages({ images, onChange, max, emptyHint, pickErrorText }: Props) {
  const setError = useSetAtom(showErrorAtom);
  const nextLocalId = useRef(0);

  const pickImage = async () => {
    try {
      const uris = await pickImages({ limit: max - images.length });

      if (uris) {
        onChange([...images, ...uris.map((uri) => ({ kind: "new" as const, localId: nextLocalId.current++, uri }))]);
      }
    } catch {
      setError(pickErrorText);
    }
  };

  return (
    <ImageStrip
      images={images.map((image) => ({ identifier: imageKey(image), imageUrl: image.uri }))}
      edit={{
        max,
        emptyHint,
        onAdd: () => void pickImage(),
        onRemove: (removed) => onChange(images.filter((image) => imageKey(image) !== removed.identifier)),
      }}
    />
  );
}
