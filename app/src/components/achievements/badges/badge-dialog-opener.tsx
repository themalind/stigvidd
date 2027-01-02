// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { Badge } from "@/utils/achievements/badges";
import { ReactNode, useState } from "react";
import BadgeDialog from "./badge-dialog";

interface Props {
  children: (open: (badge: Badge) => void) => ReactNode;
}

// keep-comment: gives the badges inside it a dialog that tells what the pressed one takes
export default function BadgeDialogOpener({ children }: Props) {
  const [opened, setOpened] = useState<Badge | null>(null);
  // keep-comment: apart from opened, so the dialog keeps its content while it fades out
  const [dialogVisible, setDialogVisible] = useState(false);

  const open = (badge: Badge) => {
    setOpened(badge);
    setDialogVisible(true);
  };

  return (
    <>
      {children(open)}
      {opened && (
        <BadgeDialog
          key={opened.key}
          badge={opened}
          visible={dialogVisible}
          onDismiss={() => setDialogVisible(false)}
        />
      )}
    </>
  );
}
