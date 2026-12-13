// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { BORDER_RADIUS } from "@/constants/constants";
import Modal from "@/components/dialog/modal";
import ModalScrim from "@/components/dialog/modal-scrim";
import CloseButton from "@/components/display/close-button";
import { Review } from "@/data/types";
import { Dimensions, StyleSheet, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-aware-scroll-view";
import { Portal, Text, useTheme } from "react-native-paper";
import { useTranslation } from "react-i18next";
import AddReviewForm from "./add-review-form";

const { height } = Dimensions.get("screen");

interface AddReviewProps {
  trailIdentifier: string;
  trailName: string;
  trailLength: number;
  review?: Review;
  visible: boolean;
  onDismiss: () => void;
}

export default function AddReview({
  visible,
  onDismiss,
  trailIdentifier,
  trailName,
  trailLength,
  review,
}: AddReviewProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  return (
    <Portal>
      {visible && <ModalScrim />}
      <Modal
        contentContainerStyle={[s.modalContainerStyle, { backgroundColor: theme.colors.surface }]}
        visible={visible}
        onDismiss={onDismiss}
      >
        <KeyboardAwareScrollView
          keyboardShouldPersistTaps="handled"
          enableOnAndroid={true}
          extraScrollHeight={20}
          contentContainerStyle={s.scrollContent}
        >
          <View style={s.titleAndCloseContainer}>
            <View style={s.topTextContainer}>
              <Text style={s.title}>{review ? t("review.editTitle") : t("review.createTitle")}</Text>
              <Text style={s.text}>{`${trailName} ${trailLength} km`}</Text>
            </View>
            <CloseButton size={30} onPress={onDismiss} />
          </View>
          <AddReviewForm
            key={review?.identifier ?? "new"}
            trailIdentifier={trailIdentifier}
            review={review}
            onSuccess={onDismiss}
          />
        </KeyboardAwareScrollView>
      </Modal>
    </Portal>
  );
}
const s = StyleSheet.create({
  modalContainerStyle: {
    height: height * 0.8,
    borderRadius: BORDER_RADIUS,
    padding: 10,
  },
  titleAndCloseContainer: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    padding: 10,
  },
  topTextContainer: {
    gap: 10,
  },
  scrollContent: {
    flexGrow: 1,
  },
  title: {
    fontSize: 17,
    fontWeight: 600,
  },
  text: {
    fontSize: 15,
  },
});
