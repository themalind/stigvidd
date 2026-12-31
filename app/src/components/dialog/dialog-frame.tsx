// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import Heading from "@/components/layout/heading";
import { BORDER_RADIUS, DIALOG_BORDER_RADIUS } from "@/constants/constants";
import Modal from "@/components/dialog/modal";
import ModalScrim from "@/components/dialog/modal-scrim";
import CloseButton from "@/components/display/close-button";
import { Point } from "@/utils/achievements/winding-path";
import { ComponentRef, ReactNode, useRef } from "react";
import { ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { Button, Icon, Portal, useTheme } from "react-native-paper";

export type DialogTone = "default" | "danger";

export interface DialogAction {
  label: string;
  onPress: () => void;
  variant?: "primary" | "danger" | "text" | "dangerText";
  testID?: string;
  disabled?: boolean;
  loading?: boolean;
}

interface Props {
  visible: boolean;
  onDismiss: () => void;
  title: string;
  icon?: string;
  tone?: DialogTone;
  showClose?: boolean;
  dismissable?: boolean;
  // keep-comment: a picture above the title, from edge to edge
  hero?: ReactNode;
  // keep-comment: large and centred, for a celebration
  largeTitle?: boolean;
  // keep-comment: gets the middle of the icon in the window
  onIconPlaced?: (middle: Point) => void;
  actions: DialogAction[];
  children?: ReactNode;
  testID?: string;
}

export default function DialogFrame({
  visible,
  onDismiss,
  title,
  icon,
  tone = "default",
  showClose = false,
  dismissable = true,
  hero,
  largeTitle = false,
  onIconPlaced,
  actions,
  children,
  testID = "dialog",
}: Props) {
  const theme = useTheme();
  const { height } = useWindowDimensions();
  const iconRef = useRef<ComponentRef<typeof View>>(null);
  const accent = tone === "danger" ? theme.colors.error : theme.colors.primary;

  return (
    <Portal>
      {visible && <ModalScrim />}
      <Modal
        testID={testID}
        visible={visible}
        onDismiss={onDismiss}
        dismissable={dismissable}
        contentContainerStyle={[s.card, { backgroundColor: theme.colors.surface }]}
      >
        <View style={{ maxHeight: height * 0.85 }}>
          {hero && <View style={s.hero}>{hero}</View>}
          <View style={s.inner}>
            <View testID={`${testID}-header`} style={[s.header, largeTitle && s.centred]}>
              <View style={s.headerLeft}>
                {icon && (
                  <View
                    testID={`${testID}-icon`}
                    ref={iconRef}
                    // keep-comment: Android drops a plain wrapper View, and measureInWindow needs it
                    collapsable={false}
                    onLayout={
                      onIconPlaced &&
                      (() =>
                        iconRef.current?.measureInWindow((x, y, width, iconHeight) =>
                          onIconPlaced({ x: x + width / 2, y: y + iconHeight / 2 }),
                        ))
                    }
                  >
                    <Icon source={icon} size={largeTitle ? 32 : 18} color={accent} />
                  </View>
                )}
                <Heading large={largeTitle} style={[s.title, { color: theme.colors.onSurface }]}>
                  {title}
                </Heading>
              </View>
              {showClose && <CloseButton testID={`${testID}-close`} onPress={onDismiss} />}
            </View>

            {children && (
              <ScrollView style={s.body} contentContainerStyle={s.bodyContent} keyboardShouldPersistTaps="handled">
                {children}
              </ScrollView>
            )}

            {actions.length > 0 && (
              <View style={s.actions}>
                {actions.map((action) => (
                  <DialogButton key={action.label} action={action} />
                ))}
              </View>
            )}
          </View>
        </View>
      </Modal>
    </Portal>
  );
}

function DialogButton({ action }: { action: DialogAction }) {
  const theme = useTheme();
  const variant = action.variant ?? "primary";
  const textOnly = variant === "text" || variant === "dangerText";
  // keep-comment: undefined leaves the colour to Paper
  const textColors = {
    danger: theme.colors.onError,
    dangerText: theme.colors.error,
    primary: undefined,
    text: undefined,
  };

  return (
    <Button
      testID={action.testID}
      mode={textOnly ? "text" : "contained"}
      onPress={action.onPress}
      disabled={action.disabled}
      loading={action.loading}
      buttonColor={variant === "danger" ? theme.colors.error : undefined}
      textColor={textColors[variant]}
      style={s.button}
    >
      {action.label}
    </Button>
  );
}

const s = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    borderRadius: DIALOG_BORDER_RADIUS,
  },
  // keep-comment: clips the picture, since clipping the card would cut off its shadow on iOS
  hero: {
    borderTopLeftRadius: DIALOG_BORDER_RADIUS,
    borderTopRightRadius: DIALOG_BORDER_RADIUS,
    overflow: "hidden",
  },
  inner: {
    flexShrink: 1,
    padding: 15,
    gap: 16,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingTop: 4,
  },
  centred: {
    justifyContent: "center",
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 1,
  },
  title: {
    flexShrink: 1,
  },
  body: {
    flexGrow: 0,
    flexShrink: 1,
  },
  bodyContent: {
    gap: 10,
  },
  actions: {
    gap: 4,
  },
  button: {
    borderRadius: BORDER_RADIUS,
  },
});
