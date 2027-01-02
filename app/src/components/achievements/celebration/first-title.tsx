// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { CelebrationText } from "@/components/dialog/celebration-dialog";
import Tag from "@/components/display/tag";
import { useTitleName } from "@/hooks/achievements/useTitleName";
import { Title } from "@/utils/achievements/titles";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";

// keep-comment: tells of the first title, which the server chooses by itself
export default function FirstTitle({ title }: { title: Title }) {
  const { t } = useTranslation();
  const titleName = useTitleName();

  return (
    <View testID="first-title" style={s.container}>
      <View style={s.row}>
        <Text>{t("titles.first")}</Text>
        <Tag tone="tertiary" label={titleName(title)} />
      </View>
      <CelebrationText>{t("titles.firstPlace")}</CelebrationText>
    </View>
  );
}

const s = StyleSheet.create({
  container: {
    alignItems: "center",
    gap: 4,
  },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
  },
});
