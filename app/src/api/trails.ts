// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { Coordinates, Trail, TrailCard, TrailLike, TrailOverview, TrailShortInfoResponse } from "@/data/types";
import { positionQuery, sendForJson } from "./core/request";

export function getPopularTrails(latitude?: number, longitude?: number): Promise<TrailOverview[]> {
  return sendForJson({
    name: "getPopularTrails",
    path: `/trails/popular${positionQuery(latitude, longitude)}`,
    endpoint: "/trails/popular",
    auth: "none",
  });
}

export function getPopularContributedTrails(latitude?: number, longitude?: number): Promise<TrailCard[]> {
  return sendForJson({
    name: "getPopularContributedTrails",
    path: `/trails/popular-contributions${positionQuery(latitude, longitude)}`,
    endpoint: "/trails/popular-contributions",
    auth: "none",
  });
}

function trailLikeRequest(identifier: string, method: "GET" | "PUT" | "DELETE"): Promise<TrailLike> {
  return sendForJson({
    name: "trailLike",
    method,
    path: `/trails/${identifier}/like`,
    endpoint: "/trails/{param}/like",
  });
}

export const getTrailLike = (identifier: string) => trailLikeRequest(identifier, "GET");
export const likeTrail = (identifier: string) => trailLikeRequest(identifier, "PUT");
export const unlikeTrail = (identifier: string) => trailLikeRequest(identifier, "DELETE");

export function getAllTrails(): Promise<TrailShortInfoResponse[]> {
  return sendForJson({ name: "getAllTrails", path: "/trails", endpoint: "/trails", auth: "none" });
}

export function getTrailByIdentifier(identifier: string): Promise<Trail> {
  return sendForJson({
    name: "getTrailByIdentifier",
    path: `/trails/${identifier}`,
    endpoint: "/trails/{param}",
    auth: "none",
  });
}

export function getTrailCard(identifier: string): Promise<TrailCard> {
  return sendForJson({
    name: "getTrailCard",
    path: `/trails/${identifier}/card`,
    endpoint: "/trails/{param}/card",
    auth: "none",
  });
}

export function getTrailCards(identifiers: string[]): Promise<TrailCard[]> {
  return sendForJson({
    name: "getTrailCards",
    method: "POST",
    path: "/trails/cards",
    endpoint: "/trails/cards",
    body: { identifiers },
    auth: "none",
  });
}

export function getCoordinatesByTrailIdentifier(identifier: string): Promise<Coordinates> {
  return sendForJson({
    name: "getCoordinatesByTrailIdentifier",
    path: `/trails/${identifier}/coordinates`,
    endpoint: "/trails/{param}/coordinates",
    auth: "none",
  });
}
