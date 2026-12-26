// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import InfoSections, { InfoSectionIcon } from "@/components/dialog/info-sections";
import { useTranslation } from "react-i18next";

const SECTIONS: { key: "walks" | "trail" | "earlier" | "onFoot" | "private"; icon: InfoSectionIcon }[] = [
  { key: "walks", icon: "walk" },
  { key: "trail", icon: "map-check-outline" },
  { key: "earlier", icon: "history" },
  { key: "onFoot", icon: "run" },
  { key: "private", icon: "lock-outline" },
];

// keep-comment: what counts towards achievements, and how "Gå leden" differs from recording a walk of one's own
export default function AchievementsInfo() {
  const { t } = useTranslation();

  return (
    <InfoSections
      testID="achievements-info"
      title={t("achievements.info.title")}
      icon="medal-outline"
      buttonSize={24}
      sections={SECTIONS.map(({ key, icon }) => ({
        icon,
        heading: t(`achievements.info.${key}.heading`),
        text: t(`achievements.info.${key}.text`),
      }))}
    />
  );
}
