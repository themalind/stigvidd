// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { BadgeOverview } from "@/utils/achievements/badges";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Text } from "react-native-paper";
import BadgeGrid from "./badge-grid";
import BadgeSection from "./badge-section";
import ShowMoreButton from "./show-more-button";

// keep-comment: the areas with a completed trail, with the untouched ones behind a button
export default function BadgeAreaSection({ areas }: { areas: BadgeOverview["areas"] }) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const { started, untouched } = areas;
  const shown = expanded ? [...started, ...untouched] : started;

  return (
    <BadgeSection testID="badges-areas" title={t("badges.areas")}>
      {shown.length > 0 ? <BadgeGrid badges={shown} /> : <Text>{t("badges.noAreaStarted")}</Text>}
      {untouched.length > 0 && (
        <ShowMoreButton
          testID="badges-areas-more"
          expanded={expanded}
          onToggle={() => setExpanded((value) => !value)}
          moreLabel={t("badges.showAllAreas")}
        />
      )}
    </BadgeSection>
  );
}
