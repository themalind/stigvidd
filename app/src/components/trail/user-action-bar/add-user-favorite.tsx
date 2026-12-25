// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { addToFavoritesAtom, removeFromFavoritesAtom, userFavoritesAtom } from "@/atoms/user-atoms";
import SaveTrailButton from "@/components/trail/user-action-bar/save-trail-button";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";

export default function AddToUserFavorite({ trailIdentifier }: { trailIdentifier: string }) {
  const { t } = useTranslation();

  return (
    <SaveTrailButton
      trailIdentifier={trailIdentifier}
      savedTrails={useAtomValue(userFavoritesAtom).data}
      add={useAtomValue(addToFavoritesAtom)}
      remove={useAtomValue(removeFromFavoritesAtom)}
      label={t("userActions.favorite")}
      savedIcon="favorite"
      unsavedIcon="favorite-border"
      signInMessage={t("userActions.notAuthFavorite")}
      testID="favorite-button"
    />
  );
}
