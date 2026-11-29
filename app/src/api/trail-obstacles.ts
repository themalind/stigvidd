// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { CreateTrailObstacleRequest, TrailObstacle, UpdateTrailObstacleRequest } from "@/data/types";
import { imageFormPart } from "./core/image-form-part";
import { send, sendForJson } from "./core/request";

export function getTrailObstaclesByTrailIdentifier(trailIdentifier: string): Promise<TrailObstacle[]> {
  return sendForJson({
    name: "getTrailObstaclesByTrailIdentifier",
    path: `/trailobstacles/trail/${trailIdentifier}`,
    endpoint: "/trailobstacles/trail/{param}",
    auth: "optional",
  });
}

export async function addSolvedVote(obstacleIdentifier: string): Promise<{ success: boolean }> {
  await send({
    name: "addSolvedVote",
    method: "POST",
    path: `/trailobstacles/solve/${obstacleIdentifier}`,
    endpoint: "/trailobstacles/solve/{param}",
  });
  return { success: true };
}

export async function deleteSolvedVote(obstacleIdentifier: string): Promise<{ success: boolean }> {
  await send({
    name: "deleteSolvedVote",
    method: "DELETE",
    path: `/trailobstacles/solve/${obstacleIdentifier}`,
    endpoint: "/trailobstacles/solve/{param}",
  });
  return { success: true };
}

export async function createTrailObstacle(request: CreateTrailObstacleRequest): Promise<{ success: boolean }> {
  // keep-comment: text-only reports keep the original JSON route, which an API deployed before obstacle images also has
  if (request.imageUris.length === 0) {
    const { imageUris: _, ...body } = request;
    await send({
      name: "createTrailObstacle",
      method: "POST",
      path: "/trailobstacles",
      endpoint: "/trailobstacles",
      body,
    });
    return { success: true };
  }

  const form = new FormData();

  request.imageUris.forEach((uri) => {
    form.append("images", imageFormPart(uri));
  });

  form.append("trailIdentifier", request.trailIdentifier);
  form.append("description", request.description);
  form.append("issueType", request.issueType);
  form.append("clientRequestId", request.clientRequestId);

  if (request.incidentLatitude !== null && request.incidentLongitude !== null) {
    form.append("incidentLatitude", `${request.incidentLatitude}`);
    form.append("incidentLongitude", `${request.incidentLongitude}`);
  }

  await send({
    name: "createTrailObstacle",
    method: "POST",
    path: "/trailobstacles/with-images",
    endpoint: "/trailobstacles/with-images",
    form,
  });
  return { success: true };
}

// keep-comment: resolves to null on the JSON route, which answers without a body
export async function updateTrailObstacle(
  obstacleIdentifier: string,
  request: UpdateTrailObstacleRequest,
): Promise<TrailObstacle | null> {
  // keep-comment: an edit that keeps the photos and the text uses the original JSON route, which an API deployed before photo editing also has
  if (request.removedImageIdentifiers.length === 0 && request.newImageUris.length === 0 && request.description) {
    await send({
      name: "updateTrailObstacle",
      method: "PUT",
      path: `/trailobstacles/${obstacleIdentifier}`,
      endpoint: "/trailobstacles/{param}",
      body: { description: request.description, issueType: request.issueType },
    });
    return null;
  }

  const form = new FormData();

  request.newImageUris.forEach((uri) => {
    form.append("images", imageFormPart(uri));
  });

  request.removedImageIdentifiers.forEach((identifier) => {
    form.append("removedImageIdentifiers", identifier);
  });

  form.append("description", request.description);
  form.append("issueType", request.issueType);

  return sendForJson({
    name: "updateTrailObstacle",
    method: "PUT",
    path: `/trailobstacles/${obstacleIdentifier}/with-images`,
    endpoint: "/trailobstacles/{param}/with-images",
    form,
  });
}

export function getObstacleIssueTypes(): Promise<string[]> {
  return sendForJson({
    name: "getObstacleIssueTypes",
    path: "/trailobstacles/issue-types",
    endpoint: "/trailobstacles/issue-types",
    auth: "none",
  });
}

export async function deleteTrailObstacle(trailObstacleIdentifier: string): Promise<{ success: boolean }> {
  await send({
    name: "deleteTrailObstacle",
    method: "DELETE",
    path: `/trailobstacles/${trailObstacleIdentifier}`,
    endpoint: "/trailobstacles/{param}",
  });
  return { success: true };
}
