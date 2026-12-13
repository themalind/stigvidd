// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { ImagePickerAsset, ImagePickerSuccessResult, MediaLibraryPermissionResponse } from "expo-image-picker";
import { permission } from "./location";

export function mediaPermission(granted: boolean): MediaLibraryPermissionResponse {
  return permission({ granted });
}

export function pickedAssets(...assets: (Partial<ImagePickerAsset> & { uri: string })[]): ImagePickerSuccessResult {
  return { canceled: false, assets: assets.map((asset) => ({ width: 4000, height: 3000, ...asset })) };
}
