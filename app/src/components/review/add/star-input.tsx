// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import StarRating from "react-native-star-rating-widget";

interface Props {
  // 0 is no stars. keep-comment: ratings are 1–5
  rating: number;
  onChange: (rating: number) => void;
  testID?: string;
}

const MAX_STARS = 5;

// Whole stars, picked by touch or stepped by a screen reader.
export default function StarInput({ rating, onChange, testID }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const step = (stars: number) => onChange(Math.min(MAX_STARS, Math.max(1, rating + stars)));

  return (
    <View
      testID={testID}
      style={s.stars}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={t("review.starsLabel")}
      accessibilityValue={{ text: t("review.starsValue", { rating }) }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) => step(e.nativeEvent.actionName === "increment" ? 1 : -1)}
    >
      <View importantForAccessibility="no-hide-descendants">
        <StarRating
          rating={rating}
          // Library bug: step="full" doesn't clamp, so a drag past the last star yields 6+. keep-comment: workaround
          onChange={(stars) => onChange(Math.min(MAX_STARS, stars))}
          maxStars={MAX_STARS}
          color={theme.colors.onSurface}
          starSize={25}
          step="full"
        />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  stars: {
    alignSelf: "flex-start",
  },
});
