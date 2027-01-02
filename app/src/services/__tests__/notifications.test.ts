// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

// babel-jest hoists jest.mock above the import. The getter reads mockIsDevice when a test runs,
// not while the factory is evaluated, so the variable is safe to use there.
let mockIsDevice = true;

jest.mock("expo-device", () => ({
  get isDevice() {
    return mockIsDevice;
  },
}));

jest.mock("expo-notifications", () => ({
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn().mockResolvedValue(undefined),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  getExpoPushTokenAsync: jest.fn(),
  addPushTokenListener: jest.fn().mockReturnValue({ remove: jest.fn() }),
  AndroidImportance: { MAX: 5 },
}));

jest.mock("@/api/notifications", () => ({
  registerPushToken: jest.fn().mockResolvedValue(undefined),
  unregisterPushToken: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("@/services/logger");

import { waitFor } from "@testing-library/react-native";
import { PermissionStatus } from "expo-location";
import { permission } from "@/test/location";
import { defined } from "@/test/defined";
import { setPlatform } from "@/test/platform";
import * as Notifications from "expo-notifications";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { registerPushToken, unregisterPushToken } from "@/api/notifications";
import { logger } from "@/services/logger";
import {
  claimNotificationResponse,
  isPushType,
  releaseNotificationResponse,
  NOTIFICATION_HANDLERS,
  notificationHandlerFor,
  registerForPushNotificationsAsync,
  unregisterForPushNotificationsAsync,
} from "../notifications";

const mockGetPermissionsAsync = jest.mocked(Notifications.getPermissionsAsync);
const mockRequestPermissionsAsync = jest.mocked(Notifications.requestPermissionsAsync);
const mockGetExpoPushTokenAsync = jest.mocked(Notifications.getExpoPushTokenAsync);
const mockRegisterPushToken = jest.mocked(registerPushToken);
const mockUnregisterPushToken = jest.mocked(unregisterPushToken);
const mockSetChannel = jest.mocked(Notifications.setNotificationChannelAsync);
const mockAddPushTokenListener = jest.mocked(Notifications.addPushTokenListener);

// setNotificationHandler runs at import time, and beforeEach clears the record of that call.
const foregroundHandler = defined(
  jest.mocked(Notifications.setNotificationHandler).mock.calls[0]?.[0],
  "the foreground handler",
);

beforeEach(() => {
  mockIsDevice = true;
});

// ── Routing maps ──────────────────────────────────────────────────────────────

describe("isPushType", () => {
  it("accepts every handled type and nothing else", () => {
    for (const type of Object.keys(NOTIFICATION_HANDLERS)) expect(isPushType(type)).toBe(true);
    expect(isPushType("kaffepaus")).toBe(false);
    expect(isPushType("toString")).toBe(false);
    expect(isPushType(undefined)).toBe(false);
  });
});

describe("notificationHandlerFor", () => {
  it("maps friend_request to the incoming friends query and the friends screen", () => {
    const handler = notificationHandlerFor({ type: "friend_request" });
    if (!handler) throw new Error("expected a handler");
    expect(handler.queryKeys({})).toEqual([["friends", "incoming"]]);
    expect(handler.route({ type: "friend_request" })).toContain("friends");
  });

  it("maps friend_request_accepted to the friends query and the friends screen", () => {
    const handler = notificationHandlerFor({ type: "friend_request_accepted" });
    if (!handler) throw new Error("expected a handler");
    expect(handler.queryKeys({})).toEqual([["friends"]]);
    expect(handler.route({ type: "friend_request_accepted" })).toContain("friends");
  });

  it("maps hike_share to the shared-hikes query and screen", () => {
    const handler = notificationHandlerFor({ type: "hike_share" });
    if (!handler) throw new Error("expected a handler");
    expect(handler.queryKeys({})).toEqual([["shared-hikes"]]);
    expect(handler.route({ type: "hike_share" })).toContain("shared-hikes");
  });

  it("gives every push type with a screen an absolute route", () => {
    const routes = Object.entries(NOTIFICATION_HANDLERS)
      .map(([type, handler]) => handler.route({ type }))
      .filter((route) => route !== undefined);

    expect(routes).not.toHaveLength(0);
    expect(routes.filter((route) => !/^\//.test(String(route)))).toEqual([]);
  });

  it.each(["event_cancelled", "event_updated", "event_promoted"])("refreshes every event query on %s", (type) => {
    const handler = notificationHandlerFor({ type });
    if (!handler) throw new Error("expected a handler");
    expect(handler.queryKeys({ type, eventIdentifier: "event-id" })).toEqual([["events"]]);
  });

  it("refreshes the invitations and that event's detail on event_invite", () => {
    const handler = notificationHandlerFor({ type: "event_invite" });
    if (!handler) throw new Error("expected a handler");
    expect(handler.queryKeys({ type: "event_invite", eventIdentifier: "event-id" })).toEqual([
      ["events", "invitations"],
      ["events", "detail", "event-id"],
    ]);
  });

  it("refreshes that board and the unread counts on event_post", () => {
    const handler = notificationHandlerFor({ type: "event_post" });
    if (!handler) throw new Error("expected a handler");
    expect(handler.queryKeys({ type: "event_post", eventIdentifier: "event-id" })).toEqual([
      ["events", "board", "event-id"],
      ["events", "mine"],
      ["events", "feed"],
    ]);
  });

  it.each(["event_invite", "event_post"])("refreshes every event query on %s without an identifier", (type) => {
    const handler = notificationHandlerFor({ type });
    if (!handler) throw new Error("expected a handler");
    expect(handler.queryKeys({ type })).toEqual([["events"]]);
  });

  it.each(["event_cancelled", "event_updated", "event_promoted", "event_invite"])(
    "opens the event detail on %s",
    (type) => {
      const handler = notificationHandlerFor({ type });
      if (!handler) throw new Error("expected a handler");
      expect(handler.route({ type, eventIdentifier: "event-id" })).toBe("/(tabs)/events/event/event-id");
    },
  );

  it("opens the board on event_post", () => {
    const handler = notificationHandlerFor({ type: "event_post" });
    if (!handler) throw new Error("expected a handler");
    expect(handler.route({ type: "event_post", eventIdentifier: "event-id" })).toBe("/(tabs)/events/board/event-id");
  });

  it("opens nothing for an event push without an identifier", () => {
    const handler = notificationHandlerFor({ type: "event_invite" });
    if (!handler) throw new Error("expected a handler");
    expect(handler.route({ type: "event_invite" })).toBeUndefined();
    expect(handler.route({ type: "event_invite", eventIdentifier: 7 })).toBeUndefined();
  });

  it.each([
    ["the trail when there is one", { trailIdentifier: "trail-id" }, "/(tabs)/trails/trail/trail-id"],
    ["the badges when there are several", {}, "/(tabs)/(profile-stack)/all-badges"],
  ])("refreshes the achievements on new_trail and opens %s", (_label, data, route) => {
    const handler = defined(notificationHandlerFor({ type: "new_trail" }), "the handler");
    expect(handler.queryKeys(data)).toEqual([["achievements"]]);
    expect(handler.route(data)).toBe(route);
  });

  it.each([
    ["an unknown type", { type: "event_invite_from_a_newer_backend" }],
    ["an inherited property name", { type: "toString" }],
    ["a non-string type", { type: 42 }],
    ["no type", {}],
    ["no data", undefined],
  ])("returns nothing for %s", (_label, data) => {
    expect(notificationHandlerFor(data)).toBeUndefined();
  });
});

// ── registerForPushNotificationsAsync ────────────────────────────────────────

describe("registerForPushNotificationsAsync", () => {
  it("returns early without requesting permissions when not on a physical device", async () => {
    mockIsDevice = false;
    await registerForPushNotificationsAsync();
    expect(mockGetPermissionsAsync).not.toHaveBeenCalled();
    expect(mockRegisterPushToken).not.toHaveBeenCalled();
  });

  it("does not register a token when permission is already denied", async () => {
    mockGetPermissionsAsync.mockResolvedValue(permission({ granted: false }));
    mockRequestPermissionsAsync.mockResolvedValue(permission({ granted: false }));

    await registerForPushNotificationsAsync();

    expect(mockGetExpoPushTokenAsync).not.toHaveBeenCalled();
    expect(mockRegisterPushToken).not.toHaveBeenCalled();
  });

  it("does not prompt again if permission was previously granted", async () => {
    mockGetPermissionsAsync.mockResolvedValue(permission({ granted: true }));
    mockGetExpoPushTokenAsync.mockResolvedValue({ type: "expo", data: "ExponentPushToken[test]" });

    await registerForPushNotificationsAsync();

    expect(mockRequestPermissionsAsync).not.toHaveBeenCalled();
  });

  it("requests permission when status is undetermined", async () => {
    mockGetPermissionsAsync.mockResolvedValue({
      ...permission({ granted: false }),
      status: PermissionStatus.UNDETERMINED,
    });
    mockRequestPermissionsAsync.mockResolvedValue(permission({ granted: true }));
    mockGetExpoPushTokenAsync.mockResolvedValue({ type: "expo", data: "ExponentPushToken[test]" });

    await registerForPushNotificationsAsync();

    expect(mockRequestPermissionsAsync).toHaveBeenCalledTimes(1);
  });

  it("registers the expo token with the backend when permission is granted", async () => {
    mockGetPermissionsAsync.mockResolvedValue(permission({ granted: true }));
    mockGetExpoPushTokenAsync.mockResolvedValue({ type: "expo", data: "ExponentPushToken[abc]" });

    await registerForPushNotificationsAsync();

    expect(mockRegisterPushToken).toHaveBeenCalledWith("ExponentPushToken[abc]", expect.any(String));
  });
});

describe("the Android notification channel", () => {
  beforeEach(() => {
    mockGetPermissionsAsync.mockResolvedValue(permission({ granted: true }));
    mockGetExpoPushTokenAsync.mockResolvedValue({ type: "expo", data: "ExponentPushToken[abc]" });
  });

  // Android shows nothing at all without a channel, and it has to exist before the
  // permission is asked for.
  it("is created before permission is requested", async () => {
    setPlatform("android");
    const order: string[] = [];
    mockSetChannel.mockImplementation(async () => {
      order.push("channel");
      return null;
    });
    mockGetPermissionsAsync.mockImplementation(async () => {
      order.push("permission");
      return permission({ granted: true });
    });

    await registerForPushNotificationsAsync();

    expect(order).toEqual(["channel", "permission"]);
  });

  it("is created at the importance that lets a banner through", async () => {
    setPlatform("android");
    await registerForPushNotificationsAsync();

    expect(mockSetChannel).toHaveBeenCalledWith("default", expect.objectContaining({ importance: 5 }));
  });

  it("is not created on iOS, which has no channels", async () => {
    setPlatform("ios");
    await registerForPushNotificationsAsync();

    expect(mockSetChannel).not.toHaveBeenCalled();
  });

  // A simulator has no APNs/FCM identity, but the channel call itself is harmless and comes
  // before that guard.
  it("is created even on an emulator", async () => {
    setPlatform("android");
    mockIsDevice = false;
    await registerForPushNotificationsAsync();

    expect(mockSetChannel).toHaveBeenCalled();
  });
});

describe("fetching the Expo token", () => {
  beforeEach(() => {
    mockGetPermissionsAsync.mockResolvedValue(permission({ granted: true }));
  });

  it("asks for it against the EAS project", async () => {
    mockGetExpoPushTokenAsync.mockResolvedValue({ type: "expo", data: "ExponentPushToken[abc]" });
    await registerForPushNotificationsAsync();

    expect(mockGetExpoPushTokenAsync).toHaveBeenCalledWith({ projectId: expect.any(String) });
  });

  // Fetching hits exp.host; a patchy network on launch must not surface as a crash, and the
  // next launch retries it anyway.
  it("gives up quietly when Expo cannot be reached", async () => {
    mockGetExpoPushTokenAsync.mockRejectedValue(new Error("network down"));

    await expect(registerForPushNotificationsAsync()).resolves.toBeUndefined();
    expect(mockRegisterPushToken).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalledWith("Could not fetch Expo push token", expect.any(Object));
  });

  it("sends the platform along with the token", async () => {
    setPlatform("android");
    mockGetExpoPushTokenAsync.mockResolvedValue({ type: "expo", data: "ExponentPushToken[abc]" });
    await registerForPushNotificationsAsync();

    expect(mockRegisterPushToken).toHaveBeenCalledWith("ExponentPushToken[abc]", "android");
  });
});

describe("a rotated token", () => {
  beforeEach(() => {
    mockGetPermissionsAsync.mockResolvedValue(permission({ granted: true }));
    mockGetExpoPushTokenAsync.mockResolvedValue({ type: "expo", data: "ExponentPushToken[abc]" });
  });

  it("is sent to the backend when Expo issues a new one", async () => {
    await registerForPushNotificationsAsync();
    const onRotate = defined(mockAddPushTokenListener.mock.calls[0], "a token listener")[0];

    onRotate({ type: "ios", data: "ExponentPushToken[xyz]" });

    await waitFor(() =>
      expect(mockRegisterPushToken).toHaveBeenLastCalledWith("ExponentPushToken[xyz]", expect.any(String)),
    );
  });

  it("logs a rotation the backend refuses", async () => {
    await registerForPushNotificationsAsync();
    const onRotate = defined(mockAddPushTokenListener.mock.calls[0], "a token listener")[0];
    mockRegisterPushToken.mockRejectedValueOnce(new Error("offline"));

    onRotate({ type: "ios", data: "ExponentPushToken[xyz]" });
    await new Promise((resolve) => setImmediate(resolve));

    expect(logger.error).toHaveBeenCalledWith("Re-registering a rotated push token failed", {
      errorMessage: "Error: offline",
    });
  });

  // Registering twice across a login/logout cycle would otherwise stack listeners and send
  // the same rotation several times.
  it("is listened for exactly once across repeated registrations", async () => {
    const removePrevious = jest.fn();
    mockAddPushTokenListener.mockReturnValueOnce({ remove: removePrevious });

    await registerForPushNotificationsAsync();
    await registerForPushNotificationsAsync();

    expect(removePrevious).toHaveBeenCalledTimes(1);
    expect(mockAddPushTokenListener).toHaveBeenCalledTimes(2);
  });
});

// The token is remembered in module scope, so each test here registers before it signs out.
describe("logging out", () => {
  beforeEach(() => {
    mockGetPermissionsAsync.mockResolvedValue(permission({ granted: true }));
    mockGetExpoPushTokenAsync.mockResolvedValue({ type: "expo", data: "ExponentPushToken[abc]" });
  });

  it("tells the backend to stop sending to this device", async () => {
    await registerForPushNotificationsAsync();
    await unregisterForPushNotificationsAsync();

    expect(mockUnregisterPushToken).toHaveBeenCalledWith("ExponentPushToken[abc]");
  });

  it("stops listening for rotations", async () => {
    const remove = jest.fn();
    mockAddPushTokenListener.mockReturnValueOnce({ remove });

    await registerForPushNotificationsAsync();
    await unregisterForPushNotificationsAsync();

    expect(remove).toHaveBeenCalledTimes(1);
  });

  // Signing out twice, or before ever registering, must not send a request with no token.
  it("says nothing to the backend a second time", async () => {
    await registerForPushNotificationsAsync();
    await unregisterForPushNotificationsAsync();
    mockUnregisterPushToken.mockClear();

    await unregisterForPushNotificationsAsync();

    expect(mockUnregisterPushToken).not.toHaveBeenCalled();
  });
});

describe("a notification arriving while the app is open", () => {
  it("is shown as a banner, silently and without a badge", async () => {
    await expect(foregroundHandler.handleNotification({} as Notifications.Notification)).resolves.toEqual({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    });
  });
});

describe("claiming a notification tap", () => {
  const KEY = "@stigvidd_handled_notifications";

  beforeEach(async () => {});

  it("claims a tap it has not seen", async () => {
    await expect(claimNotificationResponse("a")).resolves.toBe(true);
  });

  it("refuses the same tap a second time, as after a relaunch", async () => {
    await claimNotificationResponse("a");

    await expect(claimNotificationResponse("a")).resolves.toBe(false);
  });

  it("refuses an older tap after newer ones were claimed", async () => {
    await claimNotificationResponse("a");
    await claimNotificationResponse("b");
    await claimNotificationResponse("c");

    await expect(claimNotificationResponse("a")).resolves.toBe(false);
  });

  it("remembers only the latest two hundred taps", async () => {
    for (let i = 0; i < 201; i++) await claimNotificationResponse(`n${i}`);

    expect(JSON.parse((await AsyncStorage.getItem(KEY)) ?? "[]")).toHaveLength(200);
    await expect(claimNotificationResponse("n0")).resolves.toBe(true);
    await expect(claimNotificationResponse("n200")).resolves.toBe(false);
  });

  it("keeps refusing the tap Android replays on every relaunch, however many taps come between", async () => {
    await claimNotificationResponse("first");
    for (let relaunch = 0; relaunch < 3; relaunch++) {
      for (let i = 0; i < 150; i++) await claimNotificationResponse(`r${relaunch}-${i}`);

      await expect(claimNotificationResponse("first")).resolves.toBe(false);
    }
  });

  it("records both of two taps claimed at the same time", async () => {
    await expect(Promise.all([claimNotificationResponse("a"), claimNotificationResponse("b")])).resolves.toEqual([
      true,
      true,
    ]);

    await expect(claimNotificationResponse("a")).resolves.toBe(false);
    await expect(claimNotificationResponse("b")).resolves.toBe(false);
  });

  it("claims the same tap only once when it is claimed twice at the same time", async () => {
    await expect(Promise.all([claimNotificationResponse("a"), claimNotificationResponse("a")])).resolves.toEqual([
      true,
      false,
    ]);
  });

  it("keeps claiming after one claim failed", async () => {
    jest.mocked(AsyncStorage.getItem).mockRejectedValueOnce(new Error("disk full"));
    await claimNotificationResponse("a");

    await expect(claimNotificationResponse("b")).resolves.toBe(true);
    await expect(claimNotificationResponse("b")).resolves.toBe(false);
  });

  it("does not write the list again for the tap already at its front", async () => {
    await claimNotificationResponse("a");
    jest.mocked(AsyncStorage.setItem).mockClear();

    await expect(claimNotificationResponse("a")).resolves.toBe(false);
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
  });

  it("still refuses a handled tap when saving the list fails", async () => {
    await claimNotificationResponse("a");
    await claimNotificationResponse("b");
    jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error("disk full"));

    await expect(claimNotificationResponse("a")).resolves.toBe(false);
    expect(logger.warn).toHaveBeenCalledWith("Notification tap bookkeeping failed", {
      errorMessage: "Error: disk full",
    });
  });

  it("keeps claiming after a claim rejected outright", async () => {
    jest.mocked(AsyncStorage.getItem).mockRejectedValueOnce(new Error("disk full"));
    jest.mocked(logger.warn).mockImplementationOnce(() => {
      throw new Error("logger down");
    });
    await expect(claimNotificationResponse("a")).rejects.toThrow("logger down");

    await expect(claimNotificationResponse("b")).resolves.toBe(true);
  });

  it("logs when the stored list cannot be read", async () => {
    await AsyncStorage.setItem(KEY, "{trunc");
    await claimNotificationResponse("a");

    expect(logger.warn).toHaveBeenCalledWith("Handled notification list unreadable, starting over");
  });

  it("logs nothing for a first tap with no list stored yet", async () => {
    await claimNotificationResponse("a");

    expect(logger.warn).not.toHaveBeenCalled();
  });

  it("starts over from a stored value that is not a list of ids", async () => {
    await AsyncStorage.setItem(KEY, JSON.stringify({ a: 1 }));

    await expect(claimNotificationResponse("a")).resolves.toBe(true);
    await expect(claimNotificationResponse("a")).resolves.toBe(false);
  });

  it("starts over from a stored value that is not JSON", async () => {
    await AsyncStorage.setItem(KEY, "not json");

    await expect(claimNotificationResponse("a")).resolves.toBe(true);
    await expect(claimNotificationResponse("a")).resolves.toBe(false);
  });

  it("still opens the tap, and logs, when storage fails", async () => {
    jest.mocked(AsyncStorage.getItem).mockRejectedValueOnce(new Error("disk full"));

    await expect(claimNotificationResponse("a")).resolves.toBe(true);
    expect(logger.warn).toHaveBeenCalledWith("Notification tap bookkeeping failed", {
      errorMessage: "Error: disk full",
    });
  });
});

describe("giving back a claimed tap", () => {
  beforeEach(async () => {});

  it("lets the tap be claimed again", async () => {
    await claimNotificationResponse("a");
    await releaseNotificationResponse("a");

    await expect(claimNotificationResponse("a")).resolves.toBe(true);
  });

  it("leaves the other handled taps alone", async () => {
    await claimNotificationResponse("a");
    await claimNotificationResponse("b");
    await releaseNotificationResponse("b");

    await expect(claimNotificationResponse("a")).resolves.toBe(false);
  });

  it("waits for a claim still in flight, so the claim does not undo it", async () => {
    const claim = claimNotificationResponse("a");
    const release = releaseNotificationResponse("a");
    await Promise.all([claim, release]);

    await expect(claimNotificationResponse("a")).resolves.toBe(true);
  });

  it("logs, and keeps the queue moving, when storage fails", async () => {
    jest.mocked(AsyncStorage.getItem).mockRejectedValueOnce(new Error("disk full"));

    await expect(releaseNotificationResponse("a")).resolves.toBeUndefined();
    expect(logger.warn).toHaveBeenCalledWith("Notification tap bookkeeping failed", {
      errorMessage: "Error: disk full",
    });
    await expect(claimNotificationResponse("b")).resolves.toBe(true);
  });
});
