// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import TitleOption from "@/components/achievements/titles/title-option";
import DialogFrame from "@/components/dialog/dialog-frame";
import { DialogText } from "@/components/dialog/dialog-section";
import SwitchRow from "@/components/filter/switch-row";
import { TITLE_GROUPS } from "@/constants/achievement-titles";
import { useTitleName } from "@/hooks/achievements/useTitleName";
import { Title } from "@/utils/achievements/titles";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { Divider, Text, useTheme } from "react-native-paper";

// keep-comment: undefined for what the user left alone
export interface TitleChanges {
  // keep-comment: null for no title
  titleKey?: string | null;
  showToFriends?: boolean;
}

interface Props {
  titles: Title[];
  selectedKey: string | null;
  shownToFriends: boolean;
  onDismiss: () => void;
  onSave: (changes: TitleChanges) => void;
}

export default function TitleDialog({ titles, selectedKey, shownToFriends, onDismiss, onSave }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const titleName = useTitleName();
  // keep-comment: undefined until the user picks something, so a title that arrives meanwhile is not overwritten
  const [picked, setPicked] = useState<string | null>();
  const choice = picked === undefined ? selectedKey : picked;
  const [switched, setSwitched] = useState<boolean>();

  const groups = TITLE_GROUPS.map((group) => ({ group, titles: titles.filter((title) => title.group === group) }));

  return (
    <DialogFrame
      testID="title-dialog"
      visible
      onDismiss={onDismiss}
      title={t("titles.choose")}
      actions={[
        {
          label: t("common.save"),
          onPress: () => onSave({ titleKey: picked, showToFriends: switched }),
          testID: "title-dialog-save",
        },
        { label: t("common.cancel"), onPress: onDismiss, variant: "text", testID: "title-dialog-cancel" },
      ]}
    >
      <DialogText>{t("titles.intro")}</DialogText>
      <View accessibilityRole="radiogroup" style={s.list}>
        {groups
          .filter((group) => group.titles.length > 0)
          .map(({ group, titles: options }) => (
            <View key={group}>
              <Text variant="labelLarge" style={[s.group, { color: theme.colors.onSurfaceVariant }]}>
                {t(`titles.groups.${group}`)}
              </Text>
              {options.map((title) => (
                <TitleOption
                  key={title.key}
                  testID={`title-option-${title.key}`}
                  name={titleName(title)}
                  badge={title.badge}
                  selected={choice === title.key}
                  onPress={() => setPicked(title.key)}
                />
              ))}
            </View>
          ))}
        <TitleOption
          testID="title-option-none"
          name={t("titles.none")}
          selected={choice === null}
          onPress={() => setPicked(null)}
        />
      </View>
      <Divider />
      <SwitchRow
        testID="title-show-to-friends"
        label={t("titles.showToFriends")}
        hint={t("titles.showToFriendsHint")}
        value={switched ?? shownToFriends}
        onValueChange={setSwitched}
      />
    </DialogFrame>
  );
}

const s = StyleSheet.create({
  list: {
    gap: 8,
  },
  group: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
});
