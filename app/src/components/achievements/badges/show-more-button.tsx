// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import AppButton from "@/components/display/app-button";
import { useTranslation } from "react-i18next";
import { StyleSheet } from "react-native";

interface Props {
  testID: string;
  expanded: boolean;
  onToggle: () => void;
  moreLabel: string;
}

// keep-comment: shows the rest of a list of badges, and hides it again
export default function ShowMoreButton({ testID, expanded, onToggle, moreLabel }: Props) {
  const { t } = useTranslation();

  return (
    <AppButton
      testID={testID}
      mode="text"
      compact
      icon={expanded ? "chevron-up" : "chevron-down"}
      accessibilityState={{ expanded }}
      onPress={onToggle}
      style={s.button}
    >
      {expanded ? t("badges.showFewer") : moreLabel}
    </AppButton>
  );
}

const s = StyleSheet.create({
  button: {
    alignSelf: "flex-start",
  },
});
