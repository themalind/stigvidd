// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import CelebrationDialog, { CelebrationName, CelebrationText } from "@/components/dialog/celebration-dialog";
import PictureBand from "@/components/dialog/picture-band";
import Heading from "@/components/layout/heading";
import { BORDER_RADIUS } from "@/constants/constants";
import { useBadgeText } from "@/hooks/achievements/useBadgeText";
import { Badge, isUnlocked } from "@/utils/achievements/badges";
import { BoxBadge, BoxGrid, boxGrid } from "@/utils/achievements/box-grid";
import { Title } from "@/utils/achievements/titles";
import { formatFloored } from "@/utils/format/format-distance";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import FirstTitle from "./first-title";

interface Props {
  box: BoxBadge;
  all: Badge[];
  firstTitle?: Title;
  onDone: () => void;
  onOpenBadges: () => void;
}

// keep-comment: one new box in the grid, lit up among the others
export default function BoxCelebration({ box, all, firstTitle, onDone, onOpenBadges }: Props) {
  const { t } = useTranslation();
  const { name } = useBadgeText(box);
  // keep-comment: all can have been read before the walk was counted
  const grid = boxGrid(all.map((badge) => (badge.key === box.key ? box : badge)));
  // keep-comment: with two trails walked before this is shown, nothing tells which of them filled the box
  const [walked, another] = box.boxTrails?.filter((trail) => trail.completed) ?? [];

  return (
    <CelebrationDialog
      testID="badge-celebration"
      hero={
        <PictureBand testID="celebration-picture" style={s.picture}>
          <MiniGrid grid={grid} litKey={box.key} />
        </PictureBand>
      }
      confetti="small"
      seeMore={{ label: t("badges.seeAll"), onPress: onOpenBadges }}
      onDone={onDone}
    >
      <Heading>{t("celebration.newBox", { name })}</Heading>
      {walked && !another && (
        <CelebrationName>{t("celebration.inOneGo", { km: formatFloored(walked.lengthKm) })}</CelebrationName>
      )}
      {firstTitle && <FirstTitle title={firstTitle} />}
      {/* keep-comment: a secret box is not in the count */}
      {!box.secret && (
        <CelebrationText>{t("badges.progressBoxes", { current: grid.filled, target: grid.total })}</CelebrationText>
      )}
    </CelebrationDialog>
  );
}

function MiniGrid({ grid, litKey }: { grid: BoxGrid; litKey: string }) {
  const { colors } = useTheme();

  // keep-comment: an empty box is only an outline, since a grey fill does not show on the band
  const colorOf = (box: BoxBadge) => {
    if (box.key === litKey) return { backgroundColor: colors.primary, borderColor: colors.onPrimaryContainer };
    if (isUnlocked(box)) return { backgroundColor: colors.secondary, borderColor: colors.secondary };
    return { borderColor: colors.onPrimaryContainer, opacity: 0.5 };
  };

  return (
    <View style={s.rows}>
      {grid.rows.map(({ length, boxes }) => (
        <View key={length} style={s.row}>
          {boxes.map((box, column) => (
            <View key={column} testID={box ? `mini-${box.key}` : undefined} style={[s.box, box && colorOf(box)]} />
          ))}
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  picture: {
    paddingVertical: 20,
  },
  rows: {
    gap: 4,
  },
  row: {
    flexDirection: "row",
    gap: 4,
  },
  box: {
    width: 44,
    height: 20,
    borderWidth: 2,
    borderColor: "transparent",
    borderRadius: BORDER_RADIUS,
  },
});
