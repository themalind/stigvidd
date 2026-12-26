// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import SectionPanel from "@/components/layout/section-panel";
import SeeAllLink from "@/components/layout/see-all-link";
import { Achievement } from "@/data/types";
import { badgeOverview, knownBadges, previewBadges } from "@/utils/achievements/badges";
import { guardedNavigate } from "@/utils/navigation";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { StyleSheet } from "react-native";
import BadgeGrid from "./badge-grid";

const PREVIEW_COUNT = 8;

interface Props {
  achievements: Achievement[];
}

// keep-comment: the latest badges and the closest ones, with the way to them all
export default function BadgePreview({ achievements }: Props) {
  const { t } = useTranslation();
  const badges = knownBadges(achievements);
  const { unlockedCount, total } = badgeOverview(badges);

  return (
    <SectionPanel
      testID="badge-preview"
      title={t("badges.title")}
      subtitle={t("badges.unlockedOfTotal", { unlocked: unlockedCount, total })}
      headerAction={
        <SeeAllLink
          testID="badge-preview-see-all"
          label={t("badges.seeAll")}
          onPress={() => guardedNavigate(() => router.push("/(tabs)/(profile-stack)/all-badges"))}
        />
      }
      style={s.panel}
    >
      <BadgeGrid badges={previewBadges(badges, PREVIEW_COUNT)} />
    </SectionPanel>
  );
}

const s = StyleSheet.create({
  panel: {
    marginHorizontal: 0,
  },
});
