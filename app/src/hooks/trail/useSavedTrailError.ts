// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { isApiStatus } from "@/api/core/api-error";
import { showErrorAtom, showWarningAtom } from "@/atoms/snackbar-atoms";
import { useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";

// Tells the user that a change to their favourites or wishlist failed.
export function useSavedTrailError() {
  const { t } = useTranslation();
  const setWarning = useSetAtom(showWarningAtom);
  const setError = useSetAtom(showErrorAtom);

  return (error: unknown) => {
    if (isApiStatus(error, 409)) setWarning(t("userActions.alreadyInList"));
    else setError(t("userActions.errorOccurred"));
  };
}
