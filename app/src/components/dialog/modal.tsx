// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { ComponentProps } from "react";
import { useTranslation } from "react-i18next";
import { Modal as PaperModal } from "react-native-paper";

type Props = Omit<ComponentProps<typeof PaperModal>, "overlayAccessibilityLabel">;

// Paper's modal, with its backdrop named in the app's language for a screen reader.
export default function Modal(props: Props) {
  const { t } = useTranslation();

  return <PaperModal {...props} overlayAccessibilityLabel={t("common.closeModal")} />;
}
