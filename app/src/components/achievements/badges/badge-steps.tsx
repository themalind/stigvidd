// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { DialogListItem } from "@/components/dialog/dialog-section";
import { useBadgeSteps } from "@/hooks/achievements/useBadgeSteps";
import { Badge } from "@/utils/achievements/badges";
import { guardedNavigate } from "@/utils/navigation";
import { routesOf } from "@/utils/trail/trail-routes";
import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import ShowMoreButton from "./show-more-button";

const TRAILS_SHOWN = 4;

interface Props {
  badge: Badge;
  // keep-comment: runs as a trail is opened, such as closing the dialog the list is in
  onOpenTrail?: () => void;
}

// keep-comment: the named parts of a badge: those done with a tick, those left greyed out; nothing for a badge without any
// keep-comment: a tap on a trail or shared hike still to walk opens it
export default function BadgeSteps({ badge, onOpenTrail }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [expanded, setExpanded] = useState(false);
  const steps = useBadgeSteps(badge);
  if (steps.length === 0) return null;
  const open = (identifier: string) =>
    guardedNavigate(() => {
      onOpenTrail?.();
      router.push({
        pathname: routesOf({ identifier, isSharedHike: !!badge.sharedHikes }, "profile").trail,
        params: { identifier },
      });
    });
  const anyDone = steps.some((step) => step.done);
  // keep-comment: a box can have a hundred trails, and many hikes can be shared; for an area every one counts
  const shortened = !badge.area && steps.length > TRAILS_SHOWN && Boolean(badge.boxTrails ?? badge.sharedHikes);
  // keep-comment: the walked ones first, or the trail that filled the box could be among the hidden
  const first = [...steps.filter((step) => step.done), ...steps.filter((step) => !step.done)].slice(0, TRAILS_SHOWN);

  return (
    <View testID="badge-steps" style={s.steps}>
      {(shortened && !expanded ? first : steps).map((step) => {
        const { key, name, detail, done, label, trailIdentifier } = step;
        const opens = trailIdentifier !== undefined;
        const item = (
          <DialogListItem
            icon={done ? "check" : undefined}
            indented={anyDone}
            color={colors.primary}
            text={name}
            detail={detail}
            muted={!done}
            opens={opens}
          />
        );
        return opens ? (
          <Pressable
            key={key}
            testID={`badge-step-${key}`}
            accessibilityRole="link"
            accessibilityLabel={label}
            hitSlop={3}
            onPress={() => open(trailIdentifier)}
            style={s.link}
          >
            {item}
          </Pressable>
        ) : (
          <View key={key} accessible accessibilityLabel={label}>
            {item}
          </View>
        );
      })}
      {shortened && (
        <ShowMoreButton
          testID="badge-steps-more"
          expanded={expanded}
          onToggle={() => setExpanded((value) => !value)}
          moreLabel={t("badges.showAll", { count: steps.length })}
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  steps: {
    gap: 6,
  },
  link: {
    minHeight: 42,
    justifyContent: "center",
  },
});
