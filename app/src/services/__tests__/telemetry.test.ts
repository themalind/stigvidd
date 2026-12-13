// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

// The endpoint credentials are read at module load and the "already initialised" flag lives in
// module scope, so every test loads its own copy of the module through loadTelemetry.

import { mockFetch, sentRequest } from "@/test/fetch";
import { Platform } from "react-native";
import type { LogRecord } from "@/services/logger";

const mockLoggerError = jest.fn();
const mockSetLogSink = jest.fn();
const mockStartLogLifecycle = jest.fn();

jest.mock("@/services/logger", () => ({
  logger: {
    error: (...args: unknown[]) => mockLoggerError(...args),
    warn: jest.fn(),
    info: jest.fn(),
    debug: jest.fn(),
  },
  setLogSink: (...args: unknown[]) => mockSetLogSink(...args),
  startLogLifecycle: (...args: unknown[]) => mockStartLogLifecycle(...args),
}));

jest.mock("expo-constants", () => ({
  __esModule: true,
  default: { expoConfig: { version: "2.3.4", ios: { buildNumber: "17" }, android: { versionCode: 17 } } },
}));

const mockEnableRejectionTracking = jest.fn();

jest.mock("promise/setimmediate/rejection-tracking", () => ({
  enable: (...args: unknown[]) => mockEnableRejectionTracking(...args),
}));

const URL = "https://observe.test/api/stigvidd/app/_json";
const TOKEN = "dXNlcjpwYXNzY29kZQ==";

type Sink = (records: LogRecord[]) => Promise<void>;

interface RejectionHandlers {
  allRejections: boolean;
  onUnhandled: (id: number, error: unknown) => void;
  onHandled: () => void;
}

function loadTelemetry({ url, token }: { url?: string; token?: string } = { url: URL, token: TOKEN }) {
  let module!: typeof import("@/services/telemetry");
  jest.isolateModules(() => {
    // A plain copy, since assigning undefined to the real process.env stores the text "undefined".
    process.env = { ...originalEnv, EXPO_PUBLIC_OO_LOGS_URL: url, EXPO_PUBLIC_OO_LOGS_TOKEN: token };
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    module = require("@/services/telemetry");
  });
  return module;
}

// The sink initTelemetry handed the logger.
function installedSink(): Sink {
  return mockSetLogSink.mock.calls[0][0] as Sink;
}

function sentRecords() {
  return JSON.parse(sentRequest().body as string);
}

const record: LogRecord = {
  level: "error",
  message: "Kunde inte hämta leder",
  timestamp: "2026-09-07T10:00:00.000Z",
  context: { endpoint: "GET /trails" },
};

const originalEnv = { ...process.env };
let previousGlobalHandler: jest.Mock;

beforeEach(() => {
  previousGlobalHandler = jest.fn();
  jest.spyOn(ErrorUtils, "getGlobalHandler").mockReturnValue(previousGlobalHandler);
  jest.spyOn(ErrorUtils, "setGlobalHandler").mockImplementation(() => {});
});

afterEach(() => {
  process.env = { ...originalEnv };
});

describe("bootstrapping", () => {
  it("ships logs once both the endpoint and the token are configured", () => {
    loadTelemetry().initTelemetry();

    expect(mockSetLogSink).toHaveBeenCalledTimes(1);
    expect(mockStartLogLifecycle).toHaveBeenCalledTimes(1);
  });

  // Jest, CI and a local dev build all run without these, and must buffer nothing and send
  // nothing rather than fail.
  it.each([
    ["neither is set", {}],
    ["only the endpoint is set", { url: URL }],
    ["only the token is set", { token: TOKEN }],
  ])("ships nothing when %s", (_case, env) => {
    loadTelemetry(env).initTelemetry();

    expect(mockSetLogSink).not.toHaveBeenCalled();
    expect(mockStartLogLifecycle).not.toHaveBeenCalled();
  });

  // Error handlers are the half that is worth having even with no log endpoint at all.
  it("installs the error handlers even with nothing configured", () => {
    loadTelemetry({}).initTelemetry();

    expect(ErrorUtils.setGlobalHandler).toHaveBeenCalledTimes(1);
    expect(mockEnableRejectionTracking).toHaveBeenCalledTimes(1);
  });

  it("is safe to call more than once", () => {
    const telemetry = loadTelemetry();
    telemetry.initTelemetry();
    telemetry.initTelemetry();

    expect(mockSetLogSink).toHaveBeenCalledTimes(1);
    expect(ErrorUtils.setGlobalHandler).toHaveBeenCalledTimes(1);
  });
});

describe("the log sink", () => {
  beforeEach(() => {
    loadTelemetry().initTelemetry();
  });

  it("posts the batch as a JSON array to the configured endpoint", async () => {
    mockFetch(200);
    await installedSink()([record]);

    const { url, init } = sentRequest();
    expect(url).toBe(URL);
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toHaveLength(1);
  });

  // An ingestion token, not a password: the value is extractable from the shipped bundle.
  it("authenticates with the ingestion token", async () => {
    mockFetch(200);
    await installedSink()([record]);

    const { headers } = sentRequest();
    expect(headers.Authorization).toBe(`Basic ${TOKEN}`);
    expect(headers["Content-Type"]).toBe("application/json");
  });

  it("sends the timestamp in the microseconds OpenObserve expects", async () => {
    mockFetch(200);
    await installedSink()([record]);

    const [entry] = sentRecords();
    expect(entry._timestamp).toBe(new Date("2026-09-07T10:00:00.000Z").getTime() * 1000);
  });

  it("flattens the context alongside the record's own fields", async () => {
    mockFetch(200);
    await installedSink()([record]);

    const [entry] = sentRecords();
    expect(entry).toMatchObject({ level: "error", message: "Kunde inte hämta leder", endpoint: "GET /trails" });
  });

  // Nothing stops a call site passing a context key that collides with a record field, and
  // a shadowed level or message would misfile the entry in the observatory.
  it("does not let a context key shadow the record", async () => {
    mockFetch(200);
    await installedSink()([{ ...record, context: { level: "debug", message: "överskriven", _timestamp: 1 } }]);

    const [entry] = sentRecords();
    expect(entry.level).toBe("error");
    expect(entry.message).toBe("Kunde inte hämta leder");
    expect(entry._timestamp).not.toBe(1);
  });

  it("stamps every record with the app version, build, platform and OS version", async () => {
    mockFetch(200);
    await installedSink()([record, { ...record, message: "Andra" }]);

    const entries = sentRecords();
    for (const entry of entries) {
      expect(entry).toMatchObject({
        appVersion: "2.3.4",
        buildNumber: "17",
        platform: Platform.OS,
        osVersion: expect.any(String),
      });
    }
  });

  // The stream is 7-day operational logs: anything that singles out a person or a device does not belong there.
  it("adds no session, user or device identifier to a record", async () => {
    mockFetch(200);
    await installedSink()([record]);

    const [entry] = sentRecords();
    expect(Object.keys(entry).sort()).toEqual(
      ["_timestamp", "appVersion", "buildNumber", "endpoint", "level", "message", "osVersion", "platform"].sort(),
    );
  });

  it("sends one entry per record", async () => {
    mockFetch(200);
    await installedSink()([record, { ...record, message: "Andra" }]);

    const entries = sentRecords();
    expect(entries.map((entry: { message: string }) => entry.message)).toEqual(["Kunde inte hämta leder", "Andra"]);
  });

  // The logger retries a rejected sink; a silently dropped batch would look like success.
  it("rejects when the endpoint refuses the batch", async () => {
    mockFetch(401);
    await expect(installedSink()([record])).rejects.toThrow("log shipping failed: HTTP 401");
  });
});

describe("a stalled request", () => {
  beforeEach(() => {
    loadTelemetry().initTelemetry();
    jest.useFakeTimers();
  });

  // React Native's fetch has no default timeout, and the logger's `flushing` guard means one
  // held-open socket would stop log shipping for the rest of the session.
  it("is aborted rather than left holding the socket", async () => {
    let signal!: AbortSignal;
    jest.spyOn(global, "fetch").mockImplementation((_url, init) => {
      signal = init?.signal as AbortSignal;
      return new Promise(() => {});
    });

    void installedSink()([record]);
    await Promise.resolve();
    expect(signal.aborted).toBe(false);

    jest.advanceTimersByTime(15_000);
    expect(signal.aborted).toBe(true);
  });

  it("clears its timer once the request comes back", async () => {
    mockFetch(200);
    const clearTimeoutSpy = jest.spyOn(global, "clearTimeout");
    await installedSink()([record]);

    expect(clearTimeoutSpy).toHaveBeenCalled();
  });

  it("clears its timer even when the request fails", async () => {
    jest.spyOn(global, "fetch").mockRejectedValue(new Error("network down"));
    const clearTimeoutSpy = jest.spyOn(global, "clearTimeout");

    await expect(installedSink()([record])).rejects.toThrow("network down");
    expect(clearTimeoutSpy).toHaveBeenCalled();
  });
});

describe("unhandled JS errors", () => {
  beforeEach(() => {
    loadTelemetry().initTelemetry();
  });

  function installedHandler() {
    return jest.mocked(ErrorUtils.setGlobalHandler).mock.calls[0]?.[0] as (error: Error, isFatal?: boolean) => void;
  }

  it("logs the error with its stack", () => {
    const error = new Error("boom");
    installedHandler()(error, true);

    expect(mockLoggerError).toHaveBeenCalledWith("Unhandled JS error", {
      name: "Error",
      errorMessage: "boom",
      stack: error.stack,
      isFatal: true,
    });
  });

  // Replacing the red box or the RUM SDK's handler would trade crash reporting for logging.
  it("still runs the handler that was already installed", () => {
    const error = new Error("boom");
    installedHandler()(error, false);

    expect(previousGlobalHandler).toHaveBeenCalledWith(error, false);
  });
});

describe("unhandled promise rejections", () => {
  beforeEach(() => {
    loadTelemetry().initTelemetry();
  });

  function handlers(): RejectionHandlers {
    return mockEnableRejectionTracking.mock.calls[0][0] as RejectionHandlers;
  }

  it("tracks every rejection, not only the ones with a handler attached", () => {
    expect(handlers().allRejections).toBe(true);
  });

  it("logs the rejection with its id", () => {
    const error = new Error("avbruten");
    handlers().onUnhandled(7, error);

    expect(mockLoggerError).toHaveBeenCalledWith("Unhandled promise rejection", {
      rejectionId: 7,
      errorMessage: "avbruten",
      stack: error.stack,
    });
  });

  // A rejection can carry anything at all, and a plain string has no .message to read.
  it("copes with a rejection that is not an Error", () => {
    handlers().onUnhandled(8, "bara en sträng");

    expect(mockLoggerError).toHaveBeenCalledWith(
      "Unhandled promise rejection",
      expect.objectContaining({ rejectionId: 8, errorMessage: "bara en sträng" }),
    );
  });

  // Handled late is not an incident.
  it("says nothing when a rejection is handled after the fact", () => {
    handlers().onHandled();

    expect(mockLoggerError).not.toHaveBeenCalled();
  });
});
