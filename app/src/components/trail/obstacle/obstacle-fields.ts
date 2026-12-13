// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import type { FormImage } from "@/utils/image/form-images";
import { MAX_OBSTACLE_DESCRIPTION_LENGTH, MIN_OBSTACLE_DESCRIPTION_LENGTH } from "@/constants/constants";
import { z } from "zod";

export const obstacleFields = z.object({
  description: z
    .string()
    .trim()
    .max(MAX_OBSTACLE_DESCRIPTION_LENGTH, "obstacle.descriptionMax")
    .refine(
      (text) => text.length === 0 || text.length >= MIN_OBSTACLE_DESCRIPTION_LENGTH,
      "obstacle.descriptionTooShort",
    ),
  images: z.array(z.custom<FormImage>()),
  issueType: z.string().nonempty("obstacle.categoryRequired"),
});

export type ObstacleFieldValues = z.infer<typeof obstacleFields>;

export function hasDescriptionOrImage(fields: { description: string; images: FormImage[] }) {
  return fields.description.length > 0 || fields.images.length > 0;
}

export const DESCRIPTION_OR_IMAGE = {
  error: "obstacle.descriptionOrImageRequired",
  path: ["description"],
};
