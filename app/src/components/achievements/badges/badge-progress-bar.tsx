// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import ProgressBar from "@/components/display/progress-bar";
import { Badge, progressShare } from "@/utils/achievements/badges";
import { useTheme } from "react-native-paper";

// keep-comment: how far a locked badge has come
export default function BadgeProgressBar({ badge }: { badge: Badge }) {
  const { colors } = useTheme();
  return <ProgressBar testID={`badge-progress-${badge.key}`} progress={progressShare(badge)} color={colors.tertiary} />;
}
