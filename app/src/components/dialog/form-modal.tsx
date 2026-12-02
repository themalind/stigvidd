// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import ModalScrim from "@/components/dialog/modal-scrim";
import ModalFormScrollView from "@/components/form/modal-form-scroll-view";
import { BORDER_RADIUS } from "@/constants/constants";
import { useModalKeyboardLift } from "@/hooks/useModalKeyboardLift";
import { MaterialIcons } from "@expo/vector-icons";
import { ComponentProps, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, View } from "react-native";
import { Button, Modal, Portal, Text, useTheme } from "react-native-paper";

interface Props {
  visible: boolean;
  onDismiss: () => void;
  title: string;
  icon: ComponentProps<typeof MaterialIcons>["name"];
  iconColor: string;
  iconSize?: number;
  // keep-comment: shown above the scrolling fields, so it stays in view
  intro?: ReactNode;
  submitLabel: string;
  submitTestID: string;
  isPending: boolean;
  onSubmit: () => void;
  children: ReactNode;
}

// keep-comment: grows with its content up to 80% of the screen, then the fields scroll; the button stays below them
export default function FormModal({
  visible,
  onDismiss,
  title,
  icon,
  iconColor,
  iconSize = 18,
  intro,
  submitLabel,
  submitTestID,
  isPending,
  onSubmit,
  children,
}: Props) {
  const theme = useTheme();
  const { t } = useTranslation();
  const { modalStyle, maxHeight } = useModalKeyboardLift(0.8);

  return (
    <Portal>
      {visible && <ModalScrim />}
      <Modal
        style={modalStyle}
        contentContainerStyle={[s.card, { backgroundColor: theme.colors.surface }]}
        visible={visible}
        onDismiss={onDismiss}
      >
        <View testID="form-modal-card" style={[s.inner, { maxHeight }]}>
          <View style={s.header}>
            <View style={s.headerLeft}>
              <MaterialIcons name={icon} size={iconSize} color={iconColor} />
              <Text style={s.title}>{title}</Text>
            </View>
            <Pressable
              hitSlop={12}
              onPress={onDismiss}
              accessibilityRole="button"
              accessibilityLabel={t("common.close")}
            >
              <MaterialIcons name="close" size={24} color={theme.colors.onSurface} />
            </Pressable>
          </View>

          {intro}

          <ModalFormScrollView style={s.scrollView} contentContainerStyle={s.scrollContent}>
            {children}
          </ModalFormScrollView>

          <Button testID={submitTestID} onPress={onSubmit} mode="contained" style={s.button} disabled={isPending}>
            {submitLabel}
          </Button>
        </View>
      </Modal>
    </Portal>
  );
}

const s = StyleSheet.create({
  card: {
    borderRadius: BORDER_RADIUS,
  },
  inner: {
    padding: 15,
    gap: 20,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 10,
  },
  headerLeft: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
  },
  title: {
    fontWeight: "700",
    fontSize: 18,
    letterSpacing: 0.4,
  },
  scrollView: {
    flexGrow: 0,
    flexShrink: 1,
  },
  scrollContent: {
    gap: 25,
  },
  button: {
    borderRadius: BORDER_RADIUS,
  },
});
