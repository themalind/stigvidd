// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { stigviddUserAtom } from "@/atoms/user-atoms";
import CelebrationDialog, { CelebrationName, CelebrationText } from "@/components/dialog/celebration-dialog";
import PictureBand from "@/components/dialog/picture-band";
import Tag from "@/components/display/tag";
import Heading from "@/components/layout/heading";
import ProfileAvatar from "@/components/user/profile-avatar";
import { BORDER_RADIUS } from "@/constants/constants";
import { useAchievements } from "@/hooks/achievements/useAchievements";
import { useAchievementSettings } from "@/hooks/achievements/useAchievementSettings";
import { useTitleName } from "@/hooks/achievements/useTitleName";
import { Title, unlockedTitles } from "@/utils/achievements/titles";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { Text, useTheme } from "react-native-paper";
import Animated, { FlipInXUp } from "react-native-reanimated";

const FLIP_DELAY_MS = 500;

interface Props {
  title: Title;
  onDone: () => void;
}

// keep-comment: asks whether to show a new title; the one shown stays unless the user says so
export default function TitleCelebration({ title, onDone }: Props) {
  const { t } = useTranslation();
  const titleName = useTitleName();
  const { settingsQuery, chooseTitle } = useAchievementSettings();
  const { achievementsQuery } = useAchievements();

  const name = titleName(title);
  const shown = unlockedTitles(achievementsQuery.data?.achievements ?? []).find(
    ({ key }) => key === settingsQuery.data?.selectedTitleKey,
  );

  const use = () => {
    chooseTitle.mutate(title.key);
    onDone();
  };

  return (
    <CelebrationDialog
      testID="title-celebration"
      hero={<NamePreview titleName={name} />}
      confetti="small"
      seeMore={{ label: t("titles.use"), onPress: use }}
      doneLabel={shown ? t("titles.keep", { title: titleName(shown) }) : t("titles.notNow")}
      onDone={onDone}
    >
      <Heading>{t("titles.new")}</Heading>
      <CelebrationName>{name}</CelebrationName>
      <CelebrationText>{t("titles.offer")}</CelebrationText>
    </CelebrationDialog>
  );
}

// keep-comment: how the title will look by the user's name
function NamePreview({ titleName }: { titleName: string }) {
  const { colors } = useTheme();
  const { data: user } = useAtomValue(stigviddUserAtom);

  return (
    <PictureBand testID="title-preview" style={s.picture}>
      <View style={[s.card, { backgroundColor: colors.surface }]}>
        <ProfileAvatar size={52} />
        <View style={s.texts}>
          <Text variant="titleSmall">{user?.nickName}</Text>
          <Animated.View entering={FlipInXUp.delay(FLIP_DELAY_MS)}>
            <Tag tone="tertiary" label={titleName} />
          </Animated.View>
        </View>
      </View>
    </PictureBand>
  );
}

const s = StyleSheet.create({
  picture: {
    paddingVertical: 24,
    paddingHorizontal: 15,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: BORDER_RADIUS,
  },
  texts: {
    flexShrink: 1,
    gap: 6,
  },
});
