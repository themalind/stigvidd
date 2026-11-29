// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import AddImages from "@/components/media/add-images";
import type { FormImage } from "@/utils/image/form-images";
import { MAX_REVIEW_IMAGES } from "@/constants/constants";
import { useTranslation } from "react-i18next";

interface AddReviewImagesProps {
  images: FormImage[];
  onChange: (images: FormImage[]) => void;
}

export default function AddReviewImages({ images, onChange }: AddReviewImagesProps) {
  const { t } = useTranslation();

  return (
    <AddImages
      images={images}
      onChange={onChange}
      max={MAX_REVIEW_IMAGES}
      emptyHint={t("review.addImagesHint", { max: MAX_REVIEW_IMAGES })}
      pickErrorText={t("review.addImageError")}
    />
  );
}
