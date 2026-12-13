// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { userPasswordReset } from "@/api/auth";
import { asTranslationKey } from "@/i18n";
import { showSuccessAtom } from "@/atoms/snackbar-atoms";
import { BORDER_RADIUS } from "@/constants/constants";
import { useModalKeyboardLift } from "@/hooks/useModalKeyboardLift";
import { zodResolver } from "@hookform/resolvers/zod";
import Modal from "@/components/dialog/modal";
import ModalScrim from "@/components/dialog/modal-scrim";
import CloseButton from "@/components/display/close-button";
import { useSetAtom } from "jotai";
import { useState } from "react";
import { Controller, SubmitHandler, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Dimensions, StyleSheet, View } from "react-native";
import { Button, Portal, Text, TextInput, useTheme } from "react-native-paper";
import { z } from "zod";

interface Props {
  visible: boolean;
  onDismiss: () => void;
}

const resetFields = z.object({
  email: z.string({ error: "auth.validation.emailRequired" }).trim().pipe(z.email("auth.validation.emailInvalid")),
});

type FormFields = z.infer<typeof resetFields>;

const { width } = Dimensions.get("screen");

export default function ResetPasswordModal({ visible, onDismiss }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [resetError, setResetError] = useState("");
  const setSuccessMessage = useSetAtom(showSuccessAtom);
  const { modalStyle } = useModalKeyboardLift(0.6);
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormFields>({ resolver: zodResolver(resetFields) });

  const onSubmit: SubmitHandler<FormFields> = async (data) => {
    setResetError("");

    const result = await userPasswordReset(data.email);

    if (!result.success) {
      setResetError(t("auth.unknownError"));
      return;
    }

    onDismiss();
    setSuccessMessage(t("auth.checkEmail"));
  };

  return (
    <Portal>
      {visible && <ModalScrim />}
      <Modal
        style={modalStyle}
        contentContainerStyle={[s.modalContainerStyle, { backgroundColor: theme.colors.surface }]}
        visible={visible}
        onDismiss={onDismiss}
      >
        <View style={{ gap: 20, padding: 20 }}>
          <View testID="reset-password-title-row" style={s.titleDismissView}>
            <Text style={s.textTitle}>{t("auth.resetPassword")} </Text>
            <CloseButton testID="reset-password-close" onPress={onDismiss} />
          </View>
          <View style={s.textInputContainer}>
            <Controller
              control={control}
              render={({ field: { onChange, onBlur, value } }) => (
                <TextInput
                  testID="reset-password-email"
                  error={!!errors.email}
                  style={s.textInput}
                  onBlur={onBlur}
                  onChangeText={onChange}
                  value={value}
                  label={t("auth.enterEmail")}
                  accessibilityLabel={t("auth.enterEmail")}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                  theme={{
                    colors: {
                      primary: theme.colors.onSurface,
                    },
                  }}
                />
              )}
              name="email"
            />
            {errors.email && (
              <View testID="reset-password-email-error" style={s.errorContainer}>
                <Text
                  style={[
                    s.errorBadge,
                    { color: theme.colors.onErrorContainer, backgroundColor: theme.colors.errorContainer },
                  ]}
                >
                  {errors.email.message ? t(asTranslationKey(errors.email.message)) : ""}
                </Text>
              </View>
            )}
          </View>
          <Button mode="contained" style={s.button} disabled={isSubmitting} onPress={() => handleSubmit(onSubmit)()}>
            {isSubmitting ? t("common.sending") : t("common.send")}
          </Button>
          {resetError && <Text style={[s.errorText, { color: theme.colors.error }]}>{resetError}</Text>}
          <Text style={{ textAlign: "center" }}>{t("auth.checkSpam")}</Text>
        </View>
      </Modal>
    </Portal>
  );
}

const s = StyleSheet.create({
  modalContainerStyle: {
    width: width * 0.8,
    borderRadius: BORDER_RADIUS,
    padding: 10,
    alignSelf: "center",
  },
  titleDismissView: {
    justifyContent: "space-between",
    flexDirection: "row",
  },
  textInputContainer: {
    alignItems: "center",
  },
  textInput: {
    width: width * 0.65,
  },
  errorContainer: {
    // keep-comment: pinned to the field width so a long error message wraps instead of widening the modal
    width: width * 0.65,
  },
  errorBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BORDER_RADIUS,
    fontSize: 13,
    lineHeight: 17,
    fontWeight: "600",
  },
  errorText: {
    fontSize: 15,
    fontWeight: 600,
  },
  button: {
    borderRadius: BORDER_RADIUS,
  },
  textTitle: {
    fontWeight: 700,
    fontSize: 16,
  },
});
