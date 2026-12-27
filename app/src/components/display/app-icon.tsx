// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { Image } from "expo-image";

type Props = {
  size: number;
};

export default function AppIcon({ size }: Props) {
  return (
    <Image
      testID="app-icon"
      source={require("@/assets/images/mammaapp.png")}
      style={{ width: size, height: size }}
      contentFit="contain"
    />
  );
}
