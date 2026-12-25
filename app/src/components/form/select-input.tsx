// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { Picker } from "@react-native-picker/picker";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Modal, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text, useTheme } from "react-native-paper";
import { SafeAreaView } from "react-native-safe-area-context";

interface SelectOption {
  label: string;
  value: string;
}

interface SelectInputProps {
  // The heading above the field, read out after the chosen value, which alone ("All") says too little.
  title: string;
  selectedValue: string;
  onValueChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  testID?: string;
}

// keep-comment: never a Picker on Android: both its native components double-free on teardown (RN 0.81 +
// keep-comment: new arch) and crash the app; iOS keeps the wheel, PickerIOS is unaffected
export default function SelectInput({
  title,
  selectedValue,
  onValueChange,
  options,
  placeholder,
  testID = "select",
}: SelectInputProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [open, setOpen] = useState(false);

  const selectedLabel = options.find((o) => o.value === selectedValue)?.label ?? placeholder ?? t("common.select");

  return (
    <>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${selectedLabel}, ${title}`}
        style={[s.button, { backgroundColor: theme.colors.surfaceVariant, borderColor: theme.colors.outline }]}
        onPress={() => setOpen(true)}
      >
        <Text style={{ color: theme.colors.onSurface, flex: 1 }}>{selectedLabel}</Text>
        <Text style={{ color: theme.colors.onSurfaceVariant }}>▾</Text>
      </Pressable>

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        {/* The done button is the way out for a screen reader. */}
        <Pressable accessible={false} style={s.backdrop} onPress={() => setOpen(false)} />
        {/* keep-comment: without the bottom inset Android's navigation bar covers the last row */}
        <SafeAreaView edges={["bottom"]} style={[s.sheet, { backgroundColor: theme.colors.surface }]}>
          <View style={[s.header, { borderBottomColor: theme.colors.outline }]}>
            <Pressable testID={`${testID}-done`} accessibilityRole="button" onPress={() => setOpen(false)}>
              <Text style={{ color: theme.colors.primary, fontSize: 16 }}>{t("common.done")}</Text>
            </Pressable>
          </View>

          {Platform.OS === "ios" ? (
            <Picker
              selectedValue={selectedValue}
              onValueChange={(val) => onValueChange(String(val))}
              itemStyle={{ color: theme.colors.onSurface }}
            >
              {options.map((opt) => (
                <Picker.Item key={opt.value} label={opt.label} value={opt.value} color={theme.colors.onSurface} />
              ))}
            </Picker>
          ) : (
            <ScrollView>
              {options.map((opt) => {
                const isSelected = opt.value === selectedValue;
                return (
                  <Pressable
                    key={opt.value}
                    testID={`${testID}-option-${opt.value}`}
                    accessibilityRole="button"
                    accessibilityState={{ selected: opt.value === selectedValue }}
                    onPress={() => {
                      onValueChange(opt.value);
                      setOpen(false);
                    }}
                    style={({ pressed }) => [
                      s.row,
                      { borderBottomColor: theme.colors.outlineVariant },
                      pressed && { backgroundColor: theme.colors.surfaceVariant },
                    ]}
                  >
                    <Text style={{ color: isSelected ? theme.colors.primary : theme.colors.onSurface, flex: 1 }}>
                      {opt.label}
                    </Text>
                    {isSelected && <Text style={{ color: theme.colors.primary }}>✓</Text>}
                  </Pressable>
                );
              })}
            </ScrollView>
          )}
        </SafeAreaView>
      </Modal>
    </>
  );
}

const s = StyleSheet.create({
  button: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 14,
    borderRadius: 4,
    borderWidth: 1,
  },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.3)",
  },
  sheet: {
    paddingBottom: 20,
    maxHeight: "50%",
  },
  header: {
    alignItems: "flex-end",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
