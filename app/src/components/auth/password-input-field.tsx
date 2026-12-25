// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Dimensions, ReturnKeyTypeOptions, StyleSheet } from "react-native";
import { TextInput, useTheme } from "react-native-paper";

interface FieldProps {
  passwordCallback?: (password: string) => void;
  error?: boolean;
  onBlur?: () => void;
  label: string;
  onSubmitEditing?: () => void;
  returnKeyType?: ReturnKeyTypeOptions;
  // keep-comment: register needs four fields to fit without scrolling
  dense?: boolean;
  testID?: string;
}
const WIDTH = Dimensions.get("screen").width;

export default function PasswordInputField({
  passwordCallback,
  error,
  onBlur,
  label,
  onSubmitEditing,
  returnKeyType,
  dense,
  testID,
}: FieldProps) {
  const [password, setPassword] = useState("");
  const theme = useTheme();
  const { t } = useTranslation();
  const [showPassword, setShowPassword] = useState(false);

  const toggleShowPassword = () => {
    setShowPassword(!showPassword);
  };

  const handlePasswordChange = (newPassword: string) => {
    setPassword(newPassword);
    if (passwordCallback) {
      passwordCallback(newPassword);
    }
  };

  return (
    <TextInput
      testID={testID}
      error={error}
      dense={dense}
      secureTextEntry={!showPassword}
      value={password}
      onBlur={onBlur}
      onChangeText={handlePasswordChange}
      style={styles.textInput}
      label={label}
      accessibilityLabel={label}
      autoCapitalize="none"
      theme={{
        colors: {
          primary: theme.colors.onSurface,
        },
      }}
      right={
        <TextInput.Icon
          testID={testID && `${testID}-visibility`}
          icon={showPassword ? "eye-off" : "eye"}
          accessibilityLabel={showPassword ? t("auth.hidePassword") : t("auth.showPassword")}
          onPress={toggleShowPassword}
        />
      }
      onSubmitEditing={onSubmitEditing}
      returnKeyType={returnKeyType || "done"}
    />
  );
}

const styles = StyleSheet.create({
  textInput: {
    width: WIDTH * 0.65,
  },
});
