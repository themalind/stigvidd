// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { act, waitFor } from "@testing-library/react-native";
import * as Location from "expo-location";
import { USER_LOCATION_KEY, resetLocationPrompt, useUserLocation } from "@/hooks/location/useUserLocation";
import { loadConsent, resetConsent, setConsent } from "@/services/consent";
import { permission, position } from "@/test/location";
import { renderHookWithProviders } from "@/test/render";

jest.mock("expo-location");

const getPermissions = jest.mocked(Location.getForegroundPermissionsAsync);
const requestPermissions = jest.mocked(Location.requestForegroundPermissionsAsync);
const lastKnown = jest.mocked(Location.getLastKnownPositionAsync);

const REAL_POSITION = { latitude: 57.5, longitude: 12.5, isFallback: false };

async function renderLocation() {
  const rendered = await renderHookWithProviders(useUserLocation);
  await waitFor(() => expect(rendered.result.current.isFetched).toBe(true));
  return rendered;
}

beforeEach(async () => {
  resetLocationPrompt();
  getPermissions.mockResolvedValue(permission({ granted: false, canAskAgain: true }));
  requestPermissions.mockResolvedValue(permission({ granted: false, canAskAgain: false }));
  lastKnown.mockResolvedValue(position(57.5, 12.5));
  jest.mocked(Location.getCurrentPositionAsync).mockResolvedValue(position(57.5, 12.5));
  resetConsent();
  await loadConsent();
});

// keep-comment: the consent dialog is not dismissable, so the system prompt would land on top of it
describe("while the startup consent dialog is still up", () => {
  it("does not ask, and reports the fallback meanwhile", async () => {
    const { result } = await renderLocation();

    expect(requestPermissions).not.toHaveBeenCalled();
    expect(result.current.data?.isFallback).toBe(true);
  });

  it("still reports a position that is already permitted", async () => {
    getPermissions.mockResolvedValue(permission({ granted: true, canAskAgain: false }));
    const { result } = await renderLocation();

    expect(result.current.data).toEqual(REAL_POSITION);
  });

  it("asks once the answer lands, with no foreground return and no remount behind it", async () => {
    requestPermissions.mockResolvedValue(permission({ granted: true, canAskAgain: false }));
    const { result } = await renderLocation();
    expect(requestPermissions).not.toHaveBeenCalled();

    await act(() => setConsent("denied"));

    await waitFor(() => expect(result.current.data).toEqual(REAL_POSITION));
    expect(requestPermissions).toHaveBeenCalledTimes(1);
  });

  // keep-comment: the first moments of a cold start, when no stored answer is known yet and the dialog may still come up
  it("waits while the stored answer has not been read back", async () => {
    resetConsent();
    requestPermissions.mockResolvedValue(permission({ granted: true, canAskAgain: false }));
    const { result } = await renderLocation();
    expect(requestPermissions).not.toHaveBeenCalled();
    expect(result.current.data?.isFallback).toBe(true);

    await act(async () => {
      await loadConsent();
      await setConsent("denied");
    });

    await waitFor(() => expect(result.current.data).toEqual(REAL_POSITION));
    expect(requestPermissions).toHaveBeenCalledTimes(1);
  });
});

describe("once the consent dialog is answered", () => {
  beforeEach(() => setConsent("denied"));

  it("does not ask when the system says it cannot ask again", async () => {
    getPermissions.mockResolvedValue(permission({ granted: false, canAskAgain: false }));
    const { result } = await renderLocation();

    expect(requestPermissions).not.toHaveBeenCalled();
    expect(result.current.data?.isFallback).toBe(true);
  });

  it("goes on to fetch a position once the user accepts at the dialog", async () => {
    requestPermissions.mockResolvedValue(permission({ granted: true, canAskAgain: false }));
    const { result } = await renderLocation();

    expect(requestPermissions).toHaveBeenCalledTimes(1);
    expect(result.current.data).toEqual(REAL_POSITION);
  });

  it("settles for the fallback when the user declines", async () => {
    const { result } = await renderLocation();

    expect(requestPermissions).toHaveBeenCalledTimes(1);
    expect(result.current.data?.isFallback).toBe(true);
    expect(lastKnown).not.toHaveBeenCalled();
  });

  // keep-comment: on Android the prompt backgrounds the app, so asking on each refetch would loop
  it("never shows the dialog a second time in the same launch", async () => {
    const { result, queryClient } = await renderLocation();

    await act(() => queryClient.refetchQueries({ queryKey: USER_LOCATION_KEY }));

    expect(getPermissions).toHaveBeenCalledTimes(2);
    expect(requestPermissions).toHaveBeenCalledTimes(1);
    expect(result.current.data?.isFallback).toBe(true);
  });

  it("picks up a permission granted in Settings on the next refetch", async () => {
    const { result, queryClient } = await renderLocation();

    getPermissions.mockResolvedValue(permission({ granted: true, canAskAgain: false }));
    await act(() => queryClient.refetchQueries({ queryKey: USER_LOCATION_KEY }));

    await waitFor(() => expect(result.current.data).toEqual(REAL_POSITION));
    expect(requestPermissions).toHaveBeenCalledTimes(1);
  });
});
