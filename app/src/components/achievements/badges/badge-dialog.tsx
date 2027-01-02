// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import BadgeIcon from "@/components/achievements/badge-icon";
import { DialogText } from "@/components/dialog/dialog-section";
import InfoDialog from "@/components/dialog/info-dialog";
import { useBadgeText } from "@/hooks/achievements/useBadgeText";
import { Badge, badgeState, grownArea } from "@/utils/achievements/badges";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import BadgeProgressBar from "./badge-progress-bar";
import BadgeSteps from "./badge-steps";

interface Props {
  badge: Badge;
  visible: boolean;
  onDismiss: () => void;
}

// keep-comment: what a badge takes, which parts are done, and when it was unlocked or how far it is; a backdated one has no true date to show
export default function BadgeDialog({ badge, visible, onDismiss }: Props) {
  const { t, i18n } = useTranslation();
  const { name, condition, progress, label } = useBadgeText(badge);
  const grown = grownArea(badge);
  const unlockedOn =
    badge.unlockedAt &&
    new Date(badge.unlockedAt).toLocaleDateString(i18n.language, { day: "numeric", month: "long", year: "numeric" });

  return (
    <InfoDialog testID="badge-dialog" visible={visible} onDismiss={onDismiss} title={name} icon="medal-outline">
      <View style={s.icon}>
        <BadgeIcon iconKey={badge.iconKey} label={label} size={96} state={badgeState(badge)} />
      </View>
      <DialogText>{condition}</DialogText>
      {badge.boxTrails && <DialogText>{t("badges.box.fills", { count: badge.boxTrails.length })}</DialogText>}
      <BadgeSteps badge={badge} onOpenTrail={onDismiss} />
      {grown && <DialogText>{t("badges.areaGrown", grown)}</DialogText>}
      {unlockedOn && (
        <DialogText>
          {badge.backdated ? t("badges.fromEarlierWalks") : t("badges.unlockedOn", { date: unlockedOn })}
        </DialogText>
      )}
      {progress && (
        <>
          <BadgeProgressBar badge={badge} />
          <DialogText>{progress}</DialogText>
        </>
      )}
    </InfoDialog>
  );
}

const s = StyleSheet.create({
  icon: {
    alignItems: "center",
  },
});
