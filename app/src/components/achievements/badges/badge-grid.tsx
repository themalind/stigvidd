// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { Badge } from "@/utils/achievements/badges";
import { StyleSheet, View } from "react-native";
import BadgeCell from "./badge-cell";
import BadgeDialogOpener from "./badge-dialog-opener";

interface Props {
  badges: Badge[];
}

// keep-comment: badges four to a row; a tap tells what the badge takes
export default function BadgeGrid({ badges }: Props) {
  return (
    <BadgeDialogOpener>
      {(open) => (
        <View style={s.grid}>
          {badges.map((badge) => (
            <BadgeCell key={badge.key} badge={badge} onPress={() => open(badge)} />
          ))}
        </View>
      )}
    </BadgeDialogOpener>
  );
}

const s = StyleSheet.create({
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    rowGap: 14,
  },
});
