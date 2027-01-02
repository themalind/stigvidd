// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { Image } from "expo-image";
import { useTheme } from "react-native-paper";

export default function ProfileAvatar({ size }: { size: number }) {
  const theme = useTheme();

  return (
    <Image
      source={
        theme.dark
          ? require("../../assets/images/wizard-darkmode.png")
          : require("../../assets/images/wizard-lightmode.png")
      }
      testID="profile-avatar"
      style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 1, borderColor: theme.colors.outline }}
    />
  );
}
