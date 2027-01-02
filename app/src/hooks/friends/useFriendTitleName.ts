// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { titleTexts } from "@/constants/achievement-titles";
import { FriendTitle } from "@/data/types";
import { useTitleName } from "@/hooks/achievements/useTitleName";
import { useCallback } from "react";

// keep-comment: undefined for no title, and for one newer than this version of the app
export function useFriendTitleName(): (title: FriendTitle | null | undefined) => string | undefined {
  const titleName = useTitleName();

  return useCallback(
    (title) => {
      const texts = title ? titleTexts(title.titleKey) : null;
      return title && texts ? titleName({ ...texts, areaName: title.areaName }) : undefined;
    },
    [titleName],
  );
}
