// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

// keep-comment: the consent rules of docs/observability.md in executable form

import AsyncStorage from "@react-native-async-storage/async-storage";

import { track, setEventSink, flushEvents, resetAnalytics, analyticsBufferSizes } from "@/services/analytics";
import { resetConsent, setConsent, loadConsent } from "@/services/consent";
import { logger, resetLogger, setLogSink, flush } from "@/services/logger";
import type { EventName } from "@/services/event-catalogue";
import { defined } from "@/test/defined";

type Sent = Record<string, unknown>[];

function sinkCapturing(sent: Sent[]) {
  return jest.fn(async (events: Record<string, unknown>[]) => {
    sent.push(events);
  });
}

beforeEach(async () => {
  jest.clearAllMocks();
  resetAnalytics();
  resetConsent();
  resetLogger();
  await AsyncStorage.clear();
});

afterEach(() => {
  resetAnalytics();
  resetConsent();
  resetLogger();
});

describe("consent gating", () => {
  it("transmits nothing while the choice is still unknown", async () => {
    const sent: Sent[] = [];
    const sink = sinkCapturing(sent);
    setEventSink(sink);

    track("consent.granted", {});
    await flushEvents();

    expect(sink).not.toHaveBeenCalled();
    expect(sent).toHaveLength(0);
    expect(analyticsBufferSizes().pending).toBe(1);
  });

  it("releases what was held when consent is granted", async () => {
    const sent: Sent[] = [];
    setEventSink(sinkCapturing(sent));

    track("consent.granted", {});
    expect(analyticsBufferSizes().pending).toBe(1);

    await setConsent("granted");
    await flushEvents();

    expect(sent).toHaveLength(1);
    expect(sent[0]).toHaveLength(1);
    expect(sent[0]?.[0]).toMatchObject({ event: "consent.granted" });
  });

  it("DISCARDS what was held when consent is declined, rather than keeping it for later", async () => {
    const sent: Sent[] = [];
    setEventSink(sinkCapturing(sent));

    track("consent.granted", {});
    expect(analyticsBufferSizes().pending).toBe(1);

    await setConsent("denied");

    expect(analyticsBufferSizes()).toEqual({ pending: 0, buffered: 0 });

    await setConsent("granted");
    await flushEvents();

    expect(sent).toHaveLength(0);
  });

  it("sends the achievements events with consent, as they were given, and none without", async () => {
    const sent: Sent[] = [];
    setEventSink(sinkCapturing(sent));
    const sendAll = () => {
      track("achievements.turned_on", {});
      track("achievements.turned_off", { deleted: true });
      track("achievements.page_opened", {});
    };

    await setConsent("denied");
    sendAll();
    await flushEvents();
    expect(sent).toHaveLength(0);

    await setConsent("granted");
    sendAll();
    await flushEvents();
    const events = sent.flat();
    expect(events.map((e) => e.event)).toEqual([
      "achievements.turned_on",
      "achievements.turned_off",
      "achievements.page_opened",
    ]);
    expect(events[1]).toMatchObject({ deleted: true });
  });

  it("drops a later event at the door once consent is denied", async () => {
    const sent: Sent[] = [];
    setEventSink(sinkCapturing(sent));
    await setConsent("denied");

    track("hike.recording_started", { engine: "expo_task", backgroundPermission: "granted" });

    // keep-comment: the gate is in track(); a check at flush time would hold a declined user's event in memory
    expect(analyticsBufferSizes()).toEqual({ pending: 0, buffered: 0 });

    await flushEvents();
    expect(sent).toHaveLength(0);
  });

  it("stops transmitting after consent is revoked mid-session", async () => {
    const sent: Sent[] = [];
    setEventSink(sinkCapturing(sent));
    await setConsent("granted");

    await setConsent("denied");
    track("consent.granted", {});
    await flushEvents();

    expect(sent).toHaveLength(0);
  });

  it("honours a stored decline from a previous launch", async () => {
    await AsyncStorage.setItem("@stigvidd_rum_consent", "denied");
    await loadConsent();

    const sent: Sent[] = [];
    setEventSink(sinkCapturing(sent));

    track("consent.granted", {});
    await flushEvents();

    expect(sent).toHaveLength(0);
  });
});

describe("separability from the error safety net", () => {
  // keep-comment: the most important test here: error logs rest on legitimate interest, so consent must not gate them
  it("still ships an error log while analytics consent is denied", async () => {
    const logged: unknown[] = [];
    setLogSink((records) => {
      logged.push(...records);
    });

    const sent: Sent[] = [];
    setEventSink(sinkCapturing(sent));
    await setConsent("denied");

    logger.error("Something broke", { errorMessage: "boom" });
    track("consent.granted", {});

    await flush();
    await flushEvents();

    expect(sent).toHaveLength(0);
    expect(logged).toHaveLength(1);
    expect(logged[0]).toMatchObject({ level: "error", message: "Something broke" });
  });
});

describe("what leaves the device", () => {
  async function sendAndCapture(event: EventName, props: Record<string, unknown>): Promise<Record<string, unknown>> {
    const sent: Sent[] = [];
    setEventSink(sinkCapturing(sent));
    await setConsent("granted");

    // keep-comment: cast, so the redaction tests can pass properties the catalogue forbids
    (track as (e: EventName, p: Record<string, unknown>) => void)(event, props);
    await flushEvents();

    return defined(sent[0]?.[0], "a sent event");
  }

  it("never writes an analytics event to AsyncStorage", async () => {
    const setItem = jest.spyOn(AsyncStorage, "setItem");
    setEventSink(sinkCapturing([]));

    track("consent.granted", {});

    // keep-comment: a pre-consent event on disk is storage before consent (ePrivacy 5(3)); pending stays in memory
    const analyticsWrites = setItem.mock.calls.filter(([key]) => key !== "@stigvidd_rum_consent");
    expect(analyticsWrites).toHaveLength(0);
  });

  it("redacts a location-shaped property that a call site passed anyway", async () => {
    const record = await sendAndCapture("consent.granted", { latitude: 57.7, startCoordinate: "57.70891,12.93" });

    // keep-comment: redact() replaces the value and keeps the key
    expect(record.latitude).toBe("[redacted]");
    expect(record.startCoordinate).toBe("[redacted]");
    expect(JSON.stringify(record)).not.toContain("57.7");
  });

  it("coarsens numbers so a coordinate cannot survive as a numeric value", async () => {
    // keep-comment: redact() only matches strings, so a numeric coordinate is caught here by rounding
    const record = await sendAndCapture("hike.recording_stopped", {
      reason: "user",
      durationSeconds: 1800,
      distanceMeters: 4321.98765,
      pointCount: 900,
    });

    expect(record.distanceMeters).toBe(4321.99);
  });

  it("does not let a property shadow the envelope", async () => {
    const record = await sendAndCapture("consent.granted", {
      event: "spoofed",
      sessionId: "spoofed",
      level: "error",
    });

    expect(record.event).toBe("consent.granted");
    expect(record.sessionId).not.toBe("spoofed");
    expect(record.level).toBe("info");
  });

  it("carries no user, subject or email field", async () => {
    const record = await sendAndCapture("hike.recording_started", {
      engine: "native_ios",
      backgroundPermission: "granted",
    });

    const identifierish = Object.keys(record).filter((k) => /user|sub|email|ip\b/i.test(k));
    expect(identifierish).toEqual([]);
  });

  it("sends the session id, which changes between launches and is never stored", async () => {
    const first = await sendAndCapture("consent.granted", {});

    resetAnalytics();
    resetConsent();

    const second = await sendAndCapture("consent.granted", {});

    expect(first.sessionId).toEqual(expect.any(String));
    expect(second.sessionId).not.toBe(first.sessionId);

    const stored = await AsyncStorage.getItem("@stigvidd_session_id");
    expect(stored).toBeNull();
  });
});

describe("without a sink", () => {
  it("does nothing and makes no request", async () => {
    const fetchSpy = jest.spyOn(global, "fetch");
    await setConsent("granted");

    track("consent.granted", {});
    await flushEvents();

    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
