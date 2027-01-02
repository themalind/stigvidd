// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import TitleDialog, { TitleChanges } from "@/components/achievements/titles/title-dialog";
import AppButton from "@/components/display/app-button";
import { Achievement } from "@/data/types";
import { useAchievementSettings } from "@/hooks/achievements/useAchievementSettings";
import { useTitleName } from "@/hooks/achievements/useTitleName";
import { unlockedTitles } from "@/utils/achievements/titles";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet } from "react-native";
import { useTheme } from "react-native-paper";

interface Props {
  achievements: Achievement[];
}

// keep-comment: the title the user shows, and the way to change it; nothing until there is a title to choose
export default function TitleButton({ achievements }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const titleName = useTitleName();
  const { settingsQuery, chooseTitle, showTitle } = useAchievementSettings();
  const [open, setOpen] = useState(false);

  const titles = unlockedTitles(achievements);
  if (titles.length === 0) return null;

  const storedKey = settingsQuery.data?.selectedTitleKey ?? null;
  const selectedKey = chooseTitle.isPending ? chooseTitle.variables : storedKey;
  const shownToFriends = showTitle.isPending ? showTitle.variables : settingsQuery.data?.showTitleToFriends;
  // keep-comment: undefined also for a stored title the app cannot name, such as that of a removed area
  const selected = titles.find(({ key }) => key === selectedKey);

  const save = ({ titleKey, showToFriends }: TitleChanges) => {
    setOpen(false);
    // keep-comment: first, since signing out drops what still waits, and this one decides who sees the title
    if (showToFriends !== undefined) showTitle.mutate(showToFriends);
    if (titleKey !== undefined) chooseTitle.mutate(titleKey);
  };

  return (
    <>
      <AppButton
        slim
        testID="title-button"
        mode="contained"
        icon="chevron-down"
        buttonColor={theme.colors.tertiaryContainer}
        textColor={theme.colors.onTertiaryContainer}
        accessibilityLabel={selected ? t("titles.change", { title: titleName(selected) }) : undefined}
        onPress={() => setOpen(true)}
        style={s.button}
        contentStyle={s.content}
        labelStyle={s.label}
      >
        {selected ? titleName(selected) : t("titles.choose")}
      </AppButton>
      {open && (
        <TitleDialog
          titles={titles}
          selectedKey={selectedKey}
          shownToFriends={shownToFriends ?? false}
          onDismiss={() => setOpen(false)}
          onSave={save}
        />
      )}
    </>
  );
}

const s = StyleSheet.create({
  button: {
    alignSelf: "flex-start",
  },
  // keep-comment: puts the arrow after the title
  content: {
    flexDirection: "row-reverse",
  },
  // keep-comment: shortens a long area name instead of pushing the arrow out
  label: {
    flexShrink: 1,
  },
});
