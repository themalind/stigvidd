// SPDX-FileCopyrightText: 2027 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using NetTopologySuite.Geometries;

namespace Core.Interfaces.Repositories.Achievements.Models;

// keep-comment: a user's published walk; AuthorId is null once their account is deleted
// keep-comment: WalkedByOthers and FirstWalkerId are the people who have completed it, its author not counted
public record PublishedWalkFact(int TrailId, int? AuthorId, Point Start, int WalkedByOthers, int? FirstWalkerId);
