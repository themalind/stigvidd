// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { Title } from "@/utils/achievements/titles";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";

export function useTitleName(): (title: Title) => string {
  const { t } = useTranslation();

  return useCallback((title) => t(`titles.names.${title.name}`, { area: title.badge.area?.name ?? "" }), [t]);
}
