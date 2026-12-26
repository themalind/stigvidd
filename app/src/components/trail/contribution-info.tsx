// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import InfoSections, { InfoSectionIcon } from "@/components/dialog/info-sections";
import { useTranslation } from "react-i18next";

const SECTIONS: { key: "sharedBy" | "ownAssessment" | "unmarked" | "ownRisk"; icon: InfoSectionIcon }[] = [
  { key: "sharedBy", icon: "account-group-outline" },
  { key: "ownAssessment", icon: "clipboard-text-outline" },
  { key: "unmarked", icon: "map-marker-question-outline" },
  { key: "ownRisk", icon: "shield-account-outline" },
];

interface Props {
  testID?: string;
}

export default function ContributionInfo({ testID = "contribution-info" }: Props) {
  const { t } = useTranslation();

  return (
    <InfoSections
      testID={testID}
      title={t("trail.contributionInfo.title")}
      icon="account-group-outline"
      sections={SECTIONS.map(({ key, icon }) => ({
        icon,
        heading: t(`trail.contributionInfo.${key}.heading`),
        text: t(`trail.contributionInfo.${key}.text`),
      }))}
    />
  );
}
