// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { Badge } from "@/utils/achievements/badges";
import { boxGrid, isBox } from "@/utils/achievements/box-grid";
import { useTranslation } from "react-i18next";
import BadgeGrid from "./badge-grid";
import BadgeSection from "./badge-section";
import BoxGridPanel from "./box-grid-panel";

// keep-comment: the grid of trails walked in one go, and the badge for filling it
export default function BadgeChallengeSection({ challenges }: { challenges: Badge[] }) {
  const { t } = useTranslation();
  const grid = boxGrid(challenges);

  return (
    <BadgeSection
      testID="badges-challenges"
      title={t("badges.challenges")}
      note={t("badges.progressBoxes", { current: grid.filled, target: grid.total })}
    >
      <BoxGridPanel grid={grid} />
      <BadgeGrid badges={challenges.filter((badge) => !isBox(badge))} />
    </BadgeSection>
  );
}
