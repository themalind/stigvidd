// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.TrailImport.Apply;
using Core.TrailImport.Review;
using Core.TrailImport.Source;
using Infrastructure.Data.Entities;
using Infrastructure.Enums;
using Microsoft.Extensions.Logging;
using System.Net;
using System.Text.Json;
using WebDataContracts.ResponseModels.TrailImport;
using Contract = WebDataContracts.Enums;

namespace Core.Services.TrailImport;

// The admin side of the sync: uploading a source file, queueing the analysis, and walking
// the proposals it produced. Decides nothing about trails itself — nothing here writes to
// Trails, which only the apply phase does.
public class TrailImportService : ITrailImportService
{
    public const string DefaultSource = "boras-stad";

    private const int MaxPageSize = 200;
    private const int DefaultPageSize = 50;

    private static readonly string[] AllowedExtensions = [".geojson", ".json"];

    private readonly ITrailImportRepository _repository;
    private readonly ITrailImportFileStore _fileStore;
    private readonly ITrailImportAnalysisQueue _queue;
    private readonly TrailImportResponseFactory _responseFactory;
    private readonly ILogger<TrailImportService> _logger;
    private readonly ICityAreaMembershipService _cityAreaMembership;

    public TrailImportService(
        ITrailImportRepository repository,
        ITrailImportFileStore fileStore,
        ITrailImportAnalysisQueue queue,
        TrailImportResponseFactory responseFactory,
        ILogger<TrailImportService> logger,
        ICityAreaMembershipService cityAreaMembership)
    {
        _repository = repository;
        _cityAreaMembership = cityAreaMembership;
        _fileStore = fileStore;
        _queue = queue;
        _responseFactory = responseFactory;
        _logger = logger;
    }

    public async Task<Result<TrailImportSessionResponse>> CreateSessionAsync(
        Stream content, string fileName, string? source, string uploadedBy, CancellationToken ctoken)
    {
        if (string.IsNullOrWhiteSpace(fileName))
            return Result.Fail<TrailImportSessionResponse>(new Message((int)HttpStatusCode.BadRequest, "A file name is required."));

        var extension = Path.GetExtension(fileName);

        if (!AllowedExtensions.Contains(extension, StringComparer.OrdinalIgnoreCase))
            return Result.Fail<TrailImportSessionResponse>(new Message(
                (int)HttpStatusCode.BadRequest, "The file must be GeoJSON (.geojson or .json)."));

        var effectiveSource = string.IsNullOrWhiteSpace(source) ? DefaultSource : source.Trim();

        StoredImportFile stored;

        try
        {
            stored = await _fileStore.SaveAsync(content, fileName, ctoken);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "TrailImportService: CreateSessionAsync -> {fileName} could not be stored.", fileName);
            return Result.Fail<TrailImportSessionResponse>(new Message(
                (int)HttpStatusCode.InternalServerError, "The file could not be stored."));
        }

        if (stored.SizeBytes == 0)
        {
            _fileStore.Delete(stored.StoredPath);
            return Result.Fail<TrailImportSessionResponse>(new Message((int)HttpStatusCode.BadRequest, "The file is empty."));
        }

        var session = new TrailImportSession
        {
            Source = effectiveSource,
            FileName = Path.GetFileName(fileName),
            FileSizeBytes = stored.SizeBytes,
            FileHash = stored.FileHash,
            StoredPath = stored.StoredPath,
            Status = ImportSessionStatus.Uploaded,
            UploadedBy = uploadedBy,
        };

        IReadOnlyCollection<TrailImportSession> earlier;

        try
        {
            earlier = await _repository.GetSessionsByFileHashAsync(effectiveSource, stored.FileHash, ctoken);
            await _repository.AddSessionAsync(session, ctoken);
        }
        catch
        {
            // The row is what makes the file findable, so an orphan is deleted rather than left.
            _fileStore.Delete(stored.StoredPath);
            throw;
        }

        var response = _responseFactory.Create(session, counts: null);

        response.DuplicateOf = earlier.Select(s => s.Identifier).ToList();

        _logger.LogInformation(
            "TrailImportService: Session {sessionId} created from {fileName} ({bytes} bytes) by {user}.",
            session.Id, session.FileName, stored.SizeBytes, uploadedBy);

        return Result.Ok(response);
    }

    public async Task<Result<TrailImportSessionResponse>> QueueAnalysisAsync(
        int sessionId, bool force, CancellationToken ctoken)
    {
        var found = await _repository.GetSessionAsync(sessionId, ctoken);

        if (!found.IsSuccess)
            return SessionNotFound<TrailImportSessionResponse>(sessionId);

        var session = found.Value;

        // Analyzing means a worker already holds it, Applying means the apply phase does.
        if (session.Status is ImportSessionStatus.Analyzing or ImportSessionStatus.Applying)
            return Result.Fail<TrailImportSessionResponse>(new Message(
                (int)HttpStatusCode.Conflict, "The session is already being processed."));

        if (session.Status == ImportSessionStatus.Applied)
            return Result.Fail<TrailImportSessionResponse>(new Message(
                (int)HttpStatusCode.Conflict, "The session has already been applied and cannot be analysed again."));

        if (!File.Exists(session.StoredPath))
            return Result.Fail<TrailImportSessionResponse>(new Message(
                (int)HttpStatusCode.Conflict, "The uploaded file is no longer on disk. Upload it again."));

        // A new analysis replaces every proposal, and the decisions go with them. Two
        // hundred rows worked through is not something to lose to a stray click.
        if (!force)
        {
            var decided = await _repository.GetDiscardableDecisionCountAsync(sessionId, session.Source, ctoken);

            if (decided > 0)
                return Result.Fail<TrailImportSessionResponse>(new Message(
                    (int)HttpStatusCode.Conflict,
                    $"A new analysis would discard {decided} decision(s). Analyse again with force to run it anyway."));
        }

        // Set here rather than in the worker so the queued session cannot be queued twice
        // while it waits its turn.
        session.Status = ImportSessionStatus.Analyzing;
        session.ErrorMessage = null;

        await _repository.UpdateSessionAsync(session, ctoken);

        _queue.Enqueue(session.Id);

        _logger.LogInformation("TrailImportService: Session {sessionId} queued for analysis.", session.Id);

        return Result.Ok(_responseFactory.Create(session, counts: null));
    }

    public async Task<Result<IReadOnlyCollection<TrailImportSessionResponse>>> GetSessionsAsync(CancellationToken ctoken)
    {
        var sessions = await _repository.GetSessionsAsync(ctoken);

        // No counts on the list: one grouped query per session would turn a page of ten
        // into twenty round trips for a number the list does not show.
        return Result.Ok<IReadOnlyCollection<TrailImportSessionResponse>>(
            sessions.Select(s => _responseFactory.Create(s, counts: null)).ToList());
    }

    public async Task<Result<TrailImportSessionResponse>> GetSessionAsync(int sessionId, CancellationToken ctoken)
    {
        var found = await _repository.GetSessionAsync(sessionId, ctoken);

        if (!found.IsSuccess)
            return SessionNotFound<TrailImportSessionResponse>(sessionId);

        var counts = await _repository.GetProposalCountsAsync(sessionId, ctoken);

        return Result.Ok(_responseFactory.Create(found.Value, counts));
    }

    public async Task<Result<PagedResult<TrailImportProposalResponse>>> GetProposalsAsync(
        int sessionId, string? confidence, string? decision, int page, int pageSize, CancellationToken ctoken)
    {
        if (!TryParseFilter<MatchConfidence>(confidence, out var parsedConfidence))
            return Result.Fail<PagedResult<TrailImportProposalResponse>>(new Message(
                (int)HttpStatusCode.BadRequest, $"Unknown confidence. Use one of: {string.Join(", ", Enum.GetNames<MatchConfidence>())}."));

        if (!TryParseFilter<ProposalDecision>(decision, out var parsedDecision))
            return Result.Fail<PagedResult<TrailImportProposalResponse>>(new Message(
                (int)HttpStatusCode.BadRequest, $"Unknown decision. Use one of: {string.Join(", ", Enum.GetNames<ProposalDecision>())}."));

        var found = await _repository.GetSessionAsync(sessionId, ctoken);

        if (!found.IsSuccess)
            return SessionNotFound<PagedResult<TrailImportProposalResponse>>(sessionId);

        var proposals = await _repository.GetProposalsAsync(
            sessionId, parsedConfidence, parsedDecision, Math.Max(page, 1), ClampPageSize(pageSize), ctoken);

        var items = proposals.Items.Select(Response).ToList();

        return Result.Ok(new PagedResult<TrailImportProposalResponse>(
            items, proposals.Page, proposals.HasMore, proposals.TotalCount));
    }

    public async Task<Result<TrailImportPreviewResponse>> GetPreviewAsync(int sessionId, int proposalId, CancellationToken ctoken)
    {
        var found = await _repository.GetProposalAsync(sessionId, proposalId, ctoken);

        if (!found.IsSuccess)
            return Result.Fail<TrailImportPreviewResponse>(new Message((int)HttpStatusCode.NotFound, "The proposal was not found."));

        var proposal = found.Value;

        if (proposal.FeatureGeometry is null)
            return Result.Fail<TrailImportPreviewResponse>(new Message(
                (int)HttpStatusCode.Conflict, "The proposal has no geometry to preview."));

        var preview = _responseFactory.Create(proposal);

        // The decided trail wins over the suggested one: once a reviewer has relinked the
        // feature, the preview has to show what they picked. Failing both, the nearest
        // trail is drawn so an unmatched feature can be placed against something.
        var trailId = proposal.DecidedTrailId ?? proposal.SuggestedTrailId;
        preview.TrailIsNearestOnly = trailId is null;
        trailId ??= proposal.NearestTrailId;

        if (trailId is null)
            return Result.Ok(preview);

        var trail = await _repository.GetTrailForReviewAsync(trailId.Value, ctoken);

        if (!trail.IsSuccess)
        {
            // A trail deleted since the analysis ran. The feature still previews on its own.
            _logger.LogInformation("TrailImportService: Trail {trailId} on proposal {proposalId} could not be read.", trailId, proposalId);
            return Result.Ok(preview);
        }

        // Only what the feature is actually aimed at can be shared; the nearest trail is
        // drawn for orientation and nothing is linked to it.
        if (!preview.TrailIsNearestOnly)
        {
            var siblings = await _repository.GetSiblingsOnTrailAsync(
                sessionId, proposalId, trailId.Value,
                p => TrailImportSiblingResponse.Create(
                    p.Id,
                    p.FeatureName,
                    p.Decision.ToString(),
                    p.DecidedRole.ToString()),
                ctoken);

            preview.SharingTheTrail = [.. siblings];
        }

        preview.TrailId = trail.Value.TrailId;
        preview.TrailIdentifier = trail.Value.Identifier;
        preview.TrailName = trail.Value.Name;
        preview.TrailCuratedLengthKm = trail.Value.TrailLength;
        preview.TrailIsVerified = trail.Value.IsVerified;

        if (trail.Value.GeoPath is not null)
        {
            preview.TrailCoordinates = GeoPathSerializer.ToCoordinatePairs(trail.Value.GeoPath);
            preview.TrailMeasuredLengthKm = TrailLength.FromGeometry(trail.Value.GeoPath);
        }

        return Result.Ok(preview);
    }

    public async Task<Result<int>> DecideAsync(
        int sessionId, IReadOnlyCollection<int> proposalIds, string decision,
        string? trailIdentifier, string? role, string? note, ProposalOverrides? overrides,
        string decidedBy, CancellationToken ctoken)
    {
        if (proposalIds.Count == 0)
            return Result.Fail<int>(new Message((int)HttpStatusCode.BadRequest, "At least one proposal is required."));

        if (!Enum.TryParse<ProposalDecision>(decision, ignoreCase: true, out var parsedDecision)
            || !Enum.IsDefined(parsedDecision))
            return Result.Fail<int>(new Message(
                (int)HttpStatusCode.BadRequest, $"Unknown decision. Use one of: {string.Join(", ", Enum.GetNames<ProposalDecision>())}."));

        var parsedRole = TrailSourceLinkRole.Segment;

        if (!string.IsNullOrWhiteSpace(role)
            && (!Enum.TryParse(role, ignoreCase: true, out parsedRole) || !Enum.IsDefined(parsedRole)))
            return Result.Fail<int>(new Message(
                (int)HttpStatusCode.BadRequest, $"Unknown role. Use one of: {string.Join(", ", Enum.GetNames<TrailSourceLinkRole>())}."));

        // Exclude says the feature is never published, whatever the reviewer picked as role.
        if (parsedDecision == ProposalDecision.Exclude)
            parsedRole = TrailSourceLinkRole.Excluded;

        var name = string.IsNullOrWhiteSpace(overrides?.Name) ? null : overrides.Name.Trim();
        var lengthKm = overrides?.LengthKm;

        // The source's names are the long ones the database was deliberately weaned off, so
        // only a trail the import creates takes one. An existing name is never rewritten.
        if (name is not null && parsedDecision != ProposalDecision.CreateNew)
            return Result.Fail<int>(new Message(
                (int)HttpStatusCode.BadRequest, "Only CreateNew takes a name."));

        // A length has nowhere to be written unless the feature ends up on a trail.
        if (lengthKm is not null
            && parsedDecision is not (ProposalDecision.CreateNew or ProposalDecision.Accept or ProposalDecision.Relink))
            return Result.Fail<int>(new Message(
                (int)HttpStatusCode.BadRequest, "Only Accept, Relink and CreateNew take a length."));

        if (lengthKm is <= 0 or > 1000)
            return Result.Fail<int>(new Message(
                (int)HttpStatusCode.BadRequest, "A length must be more than 0 and at most 1000 km."));

        var found = await _repository.GetSessionAsync(sessionId, ctoken);

        if (!found.IsSuccess)
            return SessionNotFound<int>(sessionId);

        if (found.Value.Status != ImportSessionStatus.AwaitingReview)
            return Result.Fail<int>(new Message(
                (int)HttpStatusCode.Conflict, "Only a session awaiting review can be decided."));

        int? decidedTrailId = null;

        if (parsedDecision == ProposalDecision.Relink)
        {
            if (string.IsNullOrWhiteSpace(trailIdentifier))
                return Result.Fail<int>(new Message((int)HttpStatusCode.BadRequest, "Relink needs a trail to link to."));

            var trail = await _repository.GetTrailIdByIdentifierAsync(trailIdentifier, ctoken);

            if (!trail.IsSuccess)
                return Result.Fail<int>(new Message((int)HttpStatusCode.BadRequest, $"Trail {trailIdentifier} does not exist."));

            decidedTrailId = trail.Value;
        }

        var check = await _repository.CheckProposalsAsync(sessionId, proposalIds, ctoken);

        // Distinct, because a repeated id is one row and would otherwise fail the count.
        var requested = proposalIds.Distinct().Count();

        if (check.Found != requested)
            return Result.Fail<int>(new Message(
                (int)HttpStatusCode.BadRequest,
                $"{requested - check.Found} of the proposals do not belong to session {sessionId}."));

        // Accepting a suggestion that was never made would leave the proposal approved and
        // pointing at nothing, which the apply phase could not act on.
        if (parsedDecision == ProposalDecision.Accept && check.WithoutSuggestion > 0)
            return Result.Fail<int>(new Message(
                (int)HttpStatusCode.BadRequest,
                $"{check.WithoutSuggestion} of the proposals have no suggested trail. Relink or create instead."));

        var decided = await _repository.SetDecisionAsync(
            sessionId, proposalIds, parsedDecision, decidedTrailId, parsedRole, note,
            new ProposalOverrides(name, lengthKm), decidedBy, ctoken);

        _logger.LogInformation(
            "TrailImportService: {count} proposal(s) in session {sessionId} set to {decision} by {user}.",
            decided, sessionId, parsedDecision, decidedBy);

        return Result.Ok(decided);
    }

    public async Task<Result> DeleteSessionAsync(int sessionId, CancellationToken ctoken)
    {
        var found = await _repository.GetSessionAsync(sessionId, ctoken);

        if (!found.IsSuccess)
            return Result.Fail(new Message((int)HttpStatusCode.NotFound, $"Session {sessionId} was not found."));

        // Deleting a session a worker is holding would leave it writing proposals to a row
        // that no longer exists.
        if (found.Value.Status is ImportSessionStatus.Analyzing or ImportSessionStatus.Applying)
            return Result.Fail(new Message((int)HttpStatusCode.Conflict, "The session is being processed and cannot be deleted."));

        var deleted = await _repository.DeleteSessionAsync(sessionId, ctoken);

        if (!deleted.IsSuccess)
            return Result.Fail(new Message((int)HttpStatusCode.NotFound, $"Session {sessionId} was not found."));

        _fileStore.Delete(found.Value.StoredPath);

        _logger.LogInformation("TrailImportService: Session {sessionId} deleted.", sessionId);

        return Result.Ok();
    }

    private static int ClampPageSize(int pageSize)
    {
        return pageSize <= 0 ? DefaultPageSize : Math.Min(pageSize, MaxPageSize);
    }

    private static bool TryParseFilter<T>(string? value, out T? parsed) where T : struct, Enum
    {
        parsed = null;

        if (string.IsNullOrWhiteSpace(value))
            return true;

        if (!Enum.TryParse<T>(value, ignoreCase: true, out var result) || !Enum.IsDefined(result))
            return false;

        parsed = result;
        return true;
    }

    /// <summary>A dry run of the apply phase. Writes nothing.</summary>
    public async Task<Result<TrailImportDiffResponse>> GetDiffAsync(int sessionId, CancellationToken ctoken)
    {
        var found = await _repository.GetSessionAsync(sessionId, ctoken);

        if (!found.IsSuccess)
            return SessionNotFound<TrailImportDiffResponse>(sessionId);

        var session = found.Value;
        var plan = await _repository.GetApplyPlanAsync(sessionId, session.Source, ctoken);

        var rows = plan.Rows;

        // The panel promises what applying would write, so the figures come from the
        // planner rather than from the decisions: a decided feature does not necessarily
        // change the trail it lands on. That costs this preview the same geometry read the
        // apply does, which is the price of the promise being true.
        var read = await _repository.GetApplyInputAsync(sessionId, session.Source, ctoken);

        var writeSet = ApplyPlanner.Plan(read);

        int Decided(ProposalDecision decision) => rows.Count(r => r.Decision == decision);

        // Accept and Relink land on a trail that already exists; the same trail may take
        // several features, so it is counted once. These are the trails the apply LINKS —
        // how many it changes is writeSet.Updates.
        var linkedTrails = rows
            .Where(r => r.Decision is ProposalDecision.Accept or ProposalDecision.Relink)
            .Select(r => r.TargetTrailId)
            .OfType<int>()
            .Distinct()
            .ToList();

        // Accept agrees with the analysis and Skip defers; the other three override it.
        var againstStrongMatch = rows
            .Where(r => r.Confidence >= MatchConfidence.High
                && r.Decision is ProposalDecision.CreateNew or ProposalDecision.Exclude or ProposalDecision.Relink)
            .OrderByDescending(r => r.CoverageForward)
            .Select(r => TrailImportDiffWarningResponse.Create(
                r.ProposalId,
                r.FeatureName,
                r.Decision.ToContract<Contract.ProposalDecision>(),
                r.Confidence.ToContract<Contract.MatchConfidence>(),
                r.CoverageForward,
                r.TargetTrailName));

        // A trail whose links are all Duplicate has no Segment to merge geometry from.
        var withoutSegment = linkedTrails
            .Where(id => !plan.TrailsWithExistingSegment.Contains(id)
                && !rows.Any(r => r.TargetTrailId == id && r.Role == TrailSourceLinkRole.Segment))
            .Select(id => TrailImportDiffTrailResponse.Create(
                id,
                rows.First(r => r.TargetTrailId == id).TargetTrailName ?? string.Empty,
                rows.Count(r => r.TargetTrailId == id && r.Role == TrailSourceLinkRole.Duplicate)));

        var writes = Decided(ProposalDecision.Accept) + Decided(ProposalDecision.Relink)
            + Decided(ProposalDecision.CreateNew) + Decided(ProposalDecision.Exclude);

        var blocked = BlockedReason(session.Status, writes);

        return Result.Ok(TrailImportDiffResponse.Create(
            sessionId,
            blocked is null,
            blocked,
            writeSet.Creates.Count,
            writeSet.Updates.Count,
            linkedTrails.Count,
            writeSet.Links.Count,
            writeSet.Links.Count(l => l.Role == TrailSourceLinkRole.Excluded),
            Decided(ProposalDecision.Skip),
            Decided(ProposalDecision.Pending),
            againstStrongMatch,
            withoutSegment));
    }

    public async Task<Result<TrailImportApplyResponse>> ApplyAsync(int sessionId, CancellationToken ctoken)
    {
        var found = await _repository.GetSessionAsync(sessionId, ctoken);

        if (!found.IsSuccess)
            return SessionNotFound<TrailImportApplyResponse>(sessionId);

        var session = found.Value;

        // Applying an applied session is a no-op, not an error: the report it wrote is the
        // answer, and a retried request must not write anything a second time.
        if (session.Status == ImportSessionStatus.Applied)
            return Result.Ok(_responseFactory.Create(session, ApplyReport.Read(session.ApplyReport)));

        var read = await _repository.GetApplyInputAsync(sessionId, session.Source, ctoken);

        var input = read;

        var decided = input.Features.Count(f => f.Decision
            is ProposalDecision.Accept or ProposalDecision.Relink
            or ProposalDecision.CreateNew or ProposalDecision.Exclude);

        var blocked = BlockedReason(session.Status, decided);

        if (blocked is not null)
            return Result.Fail<TrailImportApplyResponse>(new Message((int)HttpStatusCode.Conflict, blocked));

        var writes = ApplyPlanner.Plan(input);

        var report = new ApplyReport(
            writes.Creates.Count,
            writes.Updates.Count,
            writes.Links.Count,
            writes.Links.Count(l => l.Role == TrailSourceLinkRole.Excluded),
            writes.Conflicts,
            LinkedTrails(input));

        var applied = await _repository.ApplySessionAsync(sessionId, writes, JsonSerializer.Serialize(report), ctoken);

        if (!applied.IsSuccess)
            return Result.Fail<TrailImportApplyResponse>(new Message(
                (int)HttpStatusCode.Conflict, "The session changed while it was being applied. Read it again."));

        var movedTrails = applied.Value.Values
            .Concat(writes.Updates.Where(u => u.GeoPath is not null).Select(u => u.TrailId))
            .Distinct()
            .ToList();
        await _cityAreaMembership.TrailsMovedAsync(movedTrails);

        _logger.LogInformation(
            "TrailImportService: Session {sessionId} applied. {created} trail(s) created, {updated} updated, {links} link(s) written, {conflicts} conflict(s).",
            sessionId, report.TrailsCreated, report.TrailsUpdated, report.LinksWritten, report.Conflicts.Count);

        session.Status = ImportSessionStatus.Applied;
        session.AppliedAt = DateTime.UtcNow;

        return Result.Ok(_responseFactory.Create(session, report));
    }

    // Existing trails the decisions attach a link to, counted once each. The apply may
    // change none of them and still be the run that linked them.
    private static int LinkedTrails(ApplyInput input)
    {
        return input.Features
        .Where(f => f.Decision is ProposalDecision.Accept or ProposalDecision.Relink)
        .Select(f => f.TargetTrailId)
        .OfType<int>()
        .Distinct()
        .Count();
    }

    // Why the session cannot be applied, or null when it can.
    private static string? BlockedReason(ImportSessionStatus status, int decided)
    {
        return status switch
        {
            ImportSessionStatus.AwaitingReview when decided == 0 => "No proposal has been decided yet.",
            ImportSessionStatus.AwaitingReview => null,
            ImportSessionStatus.Applied => "This session has already been applied.",
            ImportSessionStatus.Applying => "This session is being applied.",
            _ => "Only a session awaiting review can be applied.",
        };
    }

    private static Result<T> SessionNotFound<T>(int sessionId)
    {
        return Result.Fail<T>(new Message((int)HttpStatusCode.NotFound, $"Session {sessionId} was not found."));
    }

    private static TrailImportProposalResponse Response(ProposalSummary summary)
    {
        return TrailImportProposalResponse.Create(
            summary.Id,
            summary.ExternalId,
            summary.FeatureName,
            summary.Confidence.ToContract<Contract.MatchConfidence>(),
            summary.CoverageForward,
            summary.CoverageBackward,
            summary.HausdorffMetres,
            summary.MatchReason,
            summary.Decision.ToContract<Contract.ProposalDecision>(),
            summary.DecidedRole.ToContract<Contract.TrailSourceLinkRole>(),
            summary.SuggestedTrailId,
            summary.SuggestedTrailName,
            summary.NearestTrailId,
            summary.NearestTrailName,
            summary.DecidedTrailId,
            summary.DecidedTrailName,
            summary.DecidedBy,
            summary.DecidedAt,
            summary.Note,
            summary.DecidedName,
            summary.DecidedLengthKm);
    }
}
