// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import AddImages from "@/components/media/add-images";
import type { FormImage } from "@/utils/image/form-images";
import { MAX_OBSTACLE_IMAGES } from "@/constants/constants";
import { useTranslation } from "react-i18next";

interface AddObstacleImagesProps {
  images: FormImage[];
  onChange: (images: FormImage[]) => void;
}

export default function AddObstacleImages({ images, onChange }: AddObstacleImagesProps) {
  const { t } = useTranslation();

  return (
    <AddImages
      images={images}
      onChange={onChange}
      max={MAX_OBSTACLE_IMAGES}
      emptyHint={t("obstacle.addImagesHint", { max: MAX_OBSTACLE_IMAGES })}
      pickErrorText={t("obstacle.addImageError")}
    />
  );
}
