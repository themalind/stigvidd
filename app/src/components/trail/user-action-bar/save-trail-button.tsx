// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { useAuth } from "@/components/auth/auth-provider";
import NotAuthenticatedDialog from "@/components/auth/not-authenticated-msg-dialog";
import { useSavedTrailError } from "@/hooks/trail/useSavedTrailError";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { ComponentProps, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTheme } from "react-native-paper";

type IconName = ComponentProps<typeof MaterialIcons>["name"];

interface SavedTrailMutation {
  mutate: (trailIdentifier: string, options: { onError: (error: unknown) => void }) => void;
  isPending: boolean;
}

interface Props {
  trailIdentifier: string;
  savedTrails: { identifier: string }[] | undefined;
  add: SavedTrailMutation;
  remove: SavedTrailMutation;
  label: string;
  savedIcon: IconName;
  unsavedIcon: IconName;
  signInMessage: string;
  testID: string;
}

export default function SaveTrailButton({
  trailIdentifier,
  savedTrails,
  add,
  remove,
  label,
  savedIcon,
  unsavedIcon,
  signInMessage,
  testID,
}: Props) {
  const theme = useTheme();
  const { isAuthenticated } = useAuth();
  const onError = useSavedTrailError();
  const [showAuthDialog, setAuthDialog] = useState(false);
  const isSaved = savedTrails?.some((trail) => trail.identifier === trailIdentifier) ?? false;

  const handlePress = () => {
    if (!isAuthenticated) {
      setAuthDialog(true);
      return;
    }
    (isSaved ? remove : add).mutate(trailIdentifier, { onError });
  };

  return (
    <View style={s.container}>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityState={{ selected: isSaved }}
        style={s.pressable}
        onPress={handlePress}
        disabled={add.isPending || remove.isPending}
      >
        <MaterialIcons name={isSaved ? savedIcon : unsavedIcon} size={30} color={theme.colors.onSurface} />
        <Text style={[s.text, { color: theme.colors.onSurface }]}>{label}</Text>
      </Pressable>
      <NotAuthenticatedDialog
        visible={showAuthDialog}
        onDissmiss={() => setAuthDialog(false)}
        infoMessage={signInMessage}
      />
    </View>
  );
}

const s = StyleSheet.create({
  container: {
    flexDirection: "column",
  },
  pressable: {
    justifyContent: "center",
    alignItems: "center",
  },
  text: {
    fontSize: 12,
  },
});
