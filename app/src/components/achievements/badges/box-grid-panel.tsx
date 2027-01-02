// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import SectionPanel from "@/components/layout/section-panel";
import { BOX_DIFFICULTIES } from "@/constants/badge-families";
import { useBadgeText } from "@/hooks/achievements/useBadgeText";
import { BoxBadge, BoxGrid } from "@/utils/achievements/box-grid";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { Text, useTheme } from "react-native-paper";
import BadgeDialogOpener from "./badge-dialog-opener";
import BoxCell from "./box-cell";

interface Props {
  grid: BoxGrid;
}

// keep-comment: the trails walked in one go, by length and difficulty; a tap on a box tells which trails fill it
export default function BoxGridPanel({ grid }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const grey = { color: colors.onSurfaceVariant };

  return (
    <SectionPanel testID="box-grid" title={t("badges.box.title")} subtitle={t("badges.box.subtitle")} style={s.panel}>
      <BadgeDialogOpener>
        {(open) => (
          <View style={s.rows}>
            <View style={s.row}>
              <View style={s.rowHeader} />
              {BOX_DIFFICULTIES.map((difficulty) => (
                <Text key={difficulty} style={[s.columnHeader, grey]}>
                  {t(`trail.classification.${difficulty}`)}
                </Text>
              ))}
            </View>
            {grid.rows.map(({ length, boxes }) => (
              <View key={length} testID={`box-row-${length}`} style={s.row}>
                <View style={s.rowHeader}>
                  <Text style={s.length}>{t(`badges.box.length.${length}`)}</Text>
                  <Text style={[s.span, grey]}>{t(`badges.box.span.${length}`)}</Text>
                </View>
                {boxes.map((box, column) =>
                  box ? (
                    <BoxCell key={box.key} box={box} onPress={() => open(box)} />
                  ) : (
                    <View key={BOX_DIFFICULTIES[column]} style={s.noBox} />
                  ),
                )}
              </View>
            ))}
            {grid.hidden && <HiddenRow box={grid.hidden} onPress={open} />}
          </View>
        )}
      </BadgeDialogOpener>
    </SectionPanel>
  );
}

// keep-comment: one wide box for the whole secret row, so it does not tell which difficulties it has
function HiddenRow({ box, onPress }: { box: BoxBadge; onPress: (box: BoxBadge) => void }) {
  const { t } = useTranslation();
  const { condition } = useBadgeText(box);

  return (
    <View testID="box-row-hidden" style={s.row}>
      <View style={s.rowHeader}>
        <Text style={s.length}>{t("badges.box.hidden")}</Text>
      </View>
      <BoxCell box={box} hint={condition} onPress={() => onPress(box)} />
    </View>
  );
}

const s = StyleSheet.create({
  panel: {
    marginHorizontal: 0,
  },
  rows: {
    gap: 6,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  rowHeader: {
    width: 84,
  },
  columnHeader: {
    flex: 1,
    fontSize: 12,
    lineHeight: 16,
    textAlign: "center",
  },
  length: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    lineHeight: 18,
  },
  span: {
    fontSize: 12,
    lineHeight: 16,
  },
  noBox: {
    flex: 1,
  },
});
