// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import EmptyStateHint from "@/components/status/empty-state-hint";
import { guardedNavigate } from "@/utils/navigation";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";

interface Props {
  onLeave: () => void;
}

export default function NoFriendsHint({ onLeave }: Props) {
  const { t } = useTranslation();

  const openFriends = () => {
    onLeave();
    // keep-comment: a walk also opens in the home tab, where back must still lead to the profile
    guardedNavigate(() => router.navigate("/(tabs)/(profile-stack)/user/friends", { withAnchor: true }));
  };

  return (
    <View style={s.container}>
      <EmptyStateHint
        icon="account-group"
        title={t("emptyState.noFriends.title")}
        body={t("emptyState.noFriends.body")}
        action={{ label: t("profile.friends"), onPress: openFriends }}
      />
    </View>
  );
}

const s = StyleSheet.create({
  container: {
    padding: 16,
  },
});
