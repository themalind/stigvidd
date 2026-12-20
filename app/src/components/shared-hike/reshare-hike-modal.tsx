// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import Modal from "@/components/dialog/modal";
import CloseButton from "@/components/display/close-button";
import FriendPicker from "@/components/shared-hike/friend-picker";
import NoFriendsHint from "@/components/shared-hike/no-friends-hint";
import { BORDER_RADIUS } from "@/constants/constants";
import { useFriends } from "@/hooks/friends/useFriends";
import { useTranslation } from "react-i18next";
import { Dimensions, StyleSheet, View } from "react-native";
import { Divider, Icon, Portal, Text, useTheme } from "react-native-paper";

const HEIGHT = Dimensions.get("screen").height;

interface Props {
  visible: boolean;
  onDismiss: () => void;
  onShare: (friendNickNames: string[]) => void;
  isPending?: boolean;
  excludeNickNames?: string[];
}

export default function ReshareHikeModal({ visible, onDismiss, onShare, isPending, excludeNickNames }: Props) {
  const theme = useTheme();
  const { t } = useTranslation();
  const { data: friends } = useFriends(visible);
  const hasNoFriends = friends?.length === 0;

  return (
    <Portal>
      <Modal visible={visible} onDismiss={onDismiss} contentContainerStyle={s.container}>
        <View style={[s.inner, { backgroundColor: theme.colors.surface }, !hasNoFriends && s.picker]}>
          <View style={s.header}>
            <Icon source="share" size={18} color={theme.colors.primary} />
            <Text variant="titleMedium" style={{ color: theme.colors.onSurface }}>
              {t("hike.shareWithFriend")}
            </Text>
            <CloseButton onPress={onDismiss} />
          </View>
          <Divider />
          {hasNoFriends ? (
            <NoFriendsHint onLeave={onDismiss} />
          ) : (
            <FriendPicker
              enabled={visible}
              onShare={onShare}
              isPending={isPending}
              excludeNickNames={excludeNickNames}
            />
          )}
        </View>
      </Modal>
    </Portal>
  );
}

const s = StyleSheet.create({
  container: {
    marginHorizontal: 20,
    borderRadius: BORDER_RADIUS,
  },
  inner: {
    borderRadius: BORDER_RADIUS,
    overflow: "hidden",
  },
  picker: {
    height: HEIGHT * 0.75,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 16,
  },
});
