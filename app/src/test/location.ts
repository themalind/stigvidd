// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import {
  LocationGeocodedAddress,
  LocationObject,
  LocationObjectCoords,
  PermissionResponse,
  PermissionStatus,
} from "expo-location";

export function position(
  latitude: number,
  longitude: number,
  coords: Partial<LocationObjectCoords> = {},
): LocationObject {
  return {
    coords: {
      latitude,
      longitude,
      accuracy: 12,
      altitude: null,
      altitudeAccuracy: null,
      heading: null,
      speed: null,
      ...coords,
    },
    timestamp: 0,
  };
}

export function permission({
  granted,
  canAskAgain = false,
}: {
  granted: boolean;
  canAskAgain?: boolean;
}): PermissionResponse {
  return {
    granted,
    canAskAgain,
    expires: "never",
    status: granted ? PermissionStatus.GRANTED : PermissionStatus.DENIED,
  };
}

export function geocodedAddress(address: Partial<LocationGeocodedAddress>): LocationGeocodedAddress {
  return {
    city: null,
    district: null,
    streetNumber: null,
    street: null,
    region: null,
    subregion: null,
    country: null,
    postalCode: null,
    name: null,
    isoCountryCode: null,
    timezone: null,
    formattedAddress: null,
    ...address,
  };
}
