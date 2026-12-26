// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import DialogSection from "@/components/dialog/dialog-section";
import InfoDialog from "@/components/dialog/info-dialog";
import InfoButton from "@/components/display/info-button";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useState } from "react";
import { useTheme } from "react-native-paper";

export type InfoSectionIcon = keyof typeof MaterialCommunityIcons.glyphMap;

interface InfoSection {
  icon: InfoSectionIcon;
  heading: string;
  text: string;
}

interface Props {
  testID: string;
  title: string;
  icon: InfoSectionIcon;
  sections: InfoSection[];
  buttonSize?: number;
}

// keep-comment: an (i) button that opens a dialog of titled sections
export default function InfoSections({ testID, title, icon, sections, buttonSize }: Props) {
  const theme = useTheme();
  const [visible, setVisible] = useState(false);

  return (
    <>
      <InfoButton
        testID={`${testID}-button`}
        accessibilityLabel={title}
        size={buttonSize}
        onPress={() => setVisible(true)}
      />
      <InfoDialog testID={testID} visible={visible} onDismiss={() => setVisible(false)} title={title} icon={icon}>
        {sections.map((section) => (
          <DialogSection
            key={section.heading}
            testID={`${testID}-card`}
            icon={<MaterialCommunityIcons name={section.icon} size={20} color={theme.colors.primary} />}
            heading={section.heading}
            text={section.text}
          />
        ))}
      </InfoDialog>
    </>
  );
}
