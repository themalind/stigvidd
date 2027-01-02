// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { TitleTexts } from "@/constants/achievement-titles";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";

// keep-comment: areaName is the area a title for a whole area is named after
type NamedTitle = Pick<TitleTexts, "name"> & { areaName: string | null };

export function useTitleName(): (title: NamedTitle) => string {
  const { t } = useTranslation();

  return useCallback((title) => t(`titles.names.${title.name}`, { area: title.areaName ?? "" }), [t]);
}
