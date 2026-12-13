// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

// keep-comment: use as vi.mock("@/api/mutator", () => import("@/testing/fake-mutator")); only the network is faked
import { vi } from "vitest";
import { createApiMock } from "./mock-api";

const actual = await vi.importActual<typeof import("@/api/mutator")>("@/api/mutator");

export const { ApiError, describeRequest, logRefused, logUnanswered } = actual;

export const api = createApiMock();
export const { customFetch } = api;
