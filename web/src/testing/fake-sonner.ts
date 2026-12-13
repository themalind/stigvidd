// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

// keep-comment: use as vi.mock("sonner", () => import("@/testing/fake-sonner")), and assert on sonner's own toast
import { vi } from "vitest";

export const toast = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() };
