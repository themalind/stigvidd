// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using StigviddAPI;

namespace IntegrationTests.Authorization;

/// <summary>
/// AuthExtensions sets a FallbackPolicy so an endpoint without authorization metadata
/// requires a signed-in caller. These tests keep that from being undone by accident:
/// the first pins the list of deliberately public endpoints, the second insists every
/// other endpoint is gated by an attribute of its own instead of leaning on the
/// fallback, and the third pins which of them are behind the realm's only role.
/// </summary>
public class EndpointAuthorizationTests : IClassFixture<StigViddWebApplicationFactory<Program>>
{
    private readonly StigViddWebApplicationFactory<Program> _factory;

    private static readonly string[] ApprovedAnonymousEndpoints =
    [
        // Browsing trails, facilities and obstacle reports works signed out — the app
        // shows the map before anyone logs in. "cards" is a batched read despite POST.
        "GET /api/v1/CityAreas",
        "GET /api/v1/CityAreas/{identifier}",
        "GET /api/v1/Facilities",
        "GET /api/v1/Facilities/{identifier}",
        "GET /api/v1/Reviews/trail/{trailIdentifier}",
        "GET /api/v1/TrailObstacles/issue-types",
        "GET /api/v1/TrailObstacles/trail/{trailIdentifier}",
        "GET /api/v1/Trails",
        "GET /api/v1/Trails/markers",
        "GET /api/v1/Trails/popular",
        "GET /api/v1/Trails/popular-contributions",
        "GET /api/v1/Events",
        "GET /api/v1/Events/{identifier}",
        "GET /api/v1/Events/{identifier}/preview",
        "GET /api/v1/Trails/{identifier}",
        "GET /api/v1/Trails/{identifier}/card",
        "GET /api/v1/Trails/{identifier}/coordinates",
        "POST /api/v1/Trails/cards",

        // Signing up and recovering a password happen before there is a token. So does
        // proving the address afterwards: until that is done the Keycloak user is disabled,
        // so there is no token to present and none of these can require one. The two
        // reset-password routes are a browser's, not the app's -- they are opened from a mail
        // client, and the one-time token in the link is the whole credential.
        "GET /api/v1/Account/reset-password",
        "GET /api/v1/Account/verify-email",
        "POST /api/v1/Account/forgot-password",
        "POST /api/v1/Account/register",
        "POST /api/v1/Account/resend-verification",
        "POST /api/v1/Account/reset-password",
        "POST /api/v1/Account/verify-email",

        // Probes. Reached before anything is signed in and by design: healthz answers
        // liveness only and readyz runs the checks tagged ready, neither returns data.
        "* /healthz",
        "* /readyz",

        // Mapped only in Development, which is the environment the test host runs in.
        "GET /openapi/{documentName}.json",
    ];

    private static readonly string[] ApprovedAdminEndpoints =
    [
        // Curated content: trails and facilities are ours to write, and their images
        // with them. Reading any of it is anonymous, so only the writes appear here —
        // and since the admin split they all sit under api/v1/admin, on
        // AdminTrailsController and AdminFacilitiesController.
        "DELETE /api/v1/admin/facilities/images/{imageIdentifier}",
        "DELETE /api/v1/admin/facilities/{identifier}",
        "DELETE /api/v1/admin/trails/images/{imageIdentifier}",
        "POST /api/v1/admin/facilities",
        "POST /api/v1/admin/facilities/{identifier}/images",
        "POST /api/v1/admin/trails/{identifier}/images",
        "POST /api/v1/admin/trails/{identifier}/symbol",
        "PUT /api/v1/admin/facilities/{identifier}",
        "PUT /api/v1/admin/trails/{identifier}",
        "PUT /api/v1/admin/trails/{identifier}/verified",
        "GET /api/v1/admin/trails",
        "GET /api/v1/admin/dashboard",
        "GET /api/v1/admin/dashboard/attention",
        "GET /api/v1/admin/trails/{identifier}",
        "GET /api/v1/admin/trails/{identifier}/path",
        "GET /api/v1/admin/facilities",
        "POST /api/v1/admin/facilities/import",
        "POST /api/v1/admin/facilities/import/preview",
        "GET /api/v1/admin/municipalities",
        "POST /api/v1/admin/municipalities",
        "GET /api/v1/admin/facilities/import/sources",
        "POST /api/v1/admin/facilities/import/sources",
        "GET /api/v1/admin/city-areas",
        "GET /api/v1/admin/city-areas/suggestions",
        "PUT /api/v1/admin/city-areas/{identifier}/facilities/{facilityIdentifier}",
        "DELETE /api/v1/admin/city-areas/{identifier}/facilities/{facilityIdentifier}",
        "PUT /api/v1/admin/city-areas/{identifier}/trails/{trailIdentifier}",
        "DELETE /api/v1/admin/city-areas/{identifier}/trails/{trailIdentifier}",
        "DELETE /api/v1/admin/city-areas/{identifier}/excluded-facilities/{facilityIdentifier}",
        "DELETE /api/v1/admin/city-areas/{identifier}/excluded-trails/{trailIdentifier}",
        "PUT /api/v1/admin/city-areas/{identifier}/boundary",
        "PUT /api/v1/admin/city-areas/{identifier}/municipality",
        "GET /api/v1/admin/city-areas/{identifier}/boundary-suggestion",
        "GET /api/v1/admin/city-areas/{identifier}/trail-paths",
        "POST /api/v1/admin/city-areas/{identifier}/boundary-preview",
        "DELETE /api/v1/admin/city-areas/{identifier}/boundary",
        "POST /api/v1/admin/city-areas/recalculate",

        // The one write that stayed on the public controller. It is admin-gated like the
        // rest, but it is also the only admin route that needs the caller's StigVidd user
        // row, because the service records the trail's CreatedBy — which is why it could
        // not move to AdminTrailsController with the others.
        "POST /api/v1/Trails/create",

        // The media library is the whole upload store, reads included.
        "GET /api/v1/admin/media",
        "PATCH /api/v1/admin/media/{imageIdentifier}",

        // Batch reprocessing (resize/re-encode already-stored images) is the same store.
        "POST /api/v1/admin/media/reprocess",
        "GET /api/v1/admin/media/reprocess",
        "GET /api/v1/admin/media/reprocess/{identifier}",
        "POST /api/v1/admin/media/reprocess/{identifier}/cancel",
        "POST /api/v1/admin/media/reprocess/{identifier}/retry",

        // export hands out the database, the media volume and the Keycloak realm;
        // import replaces this host's data.
        "GET /api/v1/admin/export",
        "POST /api/v1/admin/import",
        "GET /api/v1/admin/transfer-info",
        "DELETE /api/v1/admin/user-mappings/{packageUserId:int}",
        "GET /api/v1/admin/keycloak-users",
        "GET /api/v1/admin/user-mappings",
        "PUT /api/v1/admin/user-mappings/{packageUserId:int}",

        // The Boras sync, gated at the class.
        "DELETE /api/v1/admin/trail-import/sessions/{id:int}",
        "GET /api/v1/admin/trail-import/sessions",
        "GET /api/v1/admin/trail-import/sessions/{id:int}",
        "GET /api/v1/admin/trail-import/sessions/{id:int}/diff",
        "GET /api/v1/admin/trail-import/sessions/{id:int}/proposals",
        "GET /api/v1/admin/trail-import/sessions/{id:int}/proposals/{proposalId:int}/preview",
        "GET /api/v1/admin/trail-import/vocabulary",
        "POST /api/v1/admin/trail-import/sessions",
        "POST /api/v1/admin/trail-import/sessions/{id:int}/analyze",
        "POST /api/v1/admin/trail-import/sessions/{id:int}/apply",
        "POST /api/v1/admin/trail-import/sessions/{id:int}/decide-bulk",
        "POST /api/v1/admin/trail-import/sessions/{id:int}/proposals/{proposalId:int}/decide",

        // The moderation queue, gated at the class. Reporting itself is on the app-facing
        // controller and only needs a signed-in caller; everything here reads other people's
        // content and one route deletes it permanently.
        "GET /api/v1/admin/content-reports/authors",
        "GET /api/v1/admin/content-reports/counts",
        "GET /api/v1/admin/content-reports/reporters",
        "GET /api/v1/admin/content-reports/reports",
        "GET /api/v1/admin/content-reports/reports/{identifier}",
        "GET /api/v1/admin/content-reports/vocabulary",
        "POST /api/v1/admin/content-reports/reports/{identifier}/decide",

        // Mail copy. Editing it changes what every recipient of that template reads,
        // and verify-email is what stands between a new account and being able to
        // log in at all.
        "GET /api/v1/admin/mail-templates",
        "GET /api/v1/admin/mail-templates/{identifier}",
        "POST /api/v1/admin/mail-templates/{identifier}/preview",
        "PUT /api/v1/admin/mail-templates/{identifier}",

        // The outbox itself. Reading it exposes every address the API has mailed and the
        // rendered body of each -- including a live password-reset link -- and purging it
        // deletes rows for good, so none of this may ever be anything but admin-only.
        "GET /api/v1/admin/mail-outbox",
        "GET /api/v1/admin/mail-outbox/counts",
        "GET /api/v1/admin/mail-outbox/{identifier}",
        "GET /api/v1/admin/mail-outbox/{identifier}/body",
        "POST /api/v1/admin/mail-outbox/purge",
        "POST /api/v1/admin/mail-outbox/{identifier}/cancel",
        "POST /api/v1/admin/mail-outbox/{identifier}/retry",

        // Banning an account. A caller who reached these without the role could silence anyone
        // in the app, or lift a ban a moderator set.
        "POST /api/v1/admin/users/lookup",
        "GET /api/v1/admin/users/{identifier}/achievements",
        "POST /api/v1/admin/users/{identifier}/achievements/recalculate",
        "DELETE /api/v1/admin/users/{identifier}/ban",
        "POST /api/v1/admin/users/{identifier}/ban",

        // keep-comment: a submission's raw path may start at someone's home, and approving one publishes it
        "DELETE /api/v1/admin/hike-submissions/{identifier}/images/{imageIdentifier}",
        "GET /api/v1/admin/hike-submissions",
        "GET /api/v1/admin/hike-submissions/{identifier}",
        "GET /api/v1/admin/hike-submissions/{identifier}/similar-routes",
        "POST /api/v1/admin/hike-submissions/{identifier}/approve",
        "POST /api/v1/admin/hike-submissions/{identifier}/reject",
        "PUT /api/v1/admin/hike-submissions/{identifier}",
        "PUT /api/v1/admin/hike-submissions/{identifier}/geometry",
    ];

    public EndpointAuthorizationTests(StigViddWebApplicationFactory<Program> factory)
    {
        _factory = factory;
    }

    [Fact]
    public void AnonymousEndpoints_ShouldBeExactlyTheApprovedOnes()
    {
        // Act
        var anonymous = Endpoints()
            .Where(endpoint => endpoint.Metadata.GetMetadata<IAllowAnonymous>() is not null)
            .Select(Describe)
            .OrderBy(description => description, StringComparer.Ordinal);

        // Assert
        anonymous.Should().BeEquivalentTo(ApprovedAnonymousEndpoints);
    }

    [Fact]
    public void ProtectedEndpoints_ShouldCarryTheirOwnAuthorizationMetadata()
    {
        // Act — an endpoint that is neither public nor gated by an attribute of its own
        // survives only because of the fallback, which exists to catch mistakes, not to
        // be relied on. A bare [Authorize] counts: the realm has one role, so "signed in"
        // is the whole requirement and names no policy.
        var ungated = Endpoints()
            .Where(endpoint => endpoint.Metadata.GetMetadata<IAllowAnonymous>() is null)
            .Where(endpoint => !endpoint.Metadata.GetOrderedMetadata<IAuthorizeData>().Any())
            .Select(Describe)
            .OrderBy(description => description, StringComparer.Ordinal);

        // Assert
        ungated.Should().BeEmpty();
    }

    [Fact]
    public void AdminEndpoints_ShouldBeExactlyTheApprovedOnes()
    {
        // Act — "AdminOnly" is the only policy left, so the set of endpoints naming one is
        // the set gated on the realm's only role. Pinning it means an attribute lost in
        // an edit shows up here rather than in production.
        //
        // This literal has to track AuthExtensions's AddPolicy. If it does not, the filter
        // matches nothing and the assertion below reports an empty collection, naming no
        // policy and no route — see
        // docs/notes/authorize-policy-names-are-unchecked-strings.md.
        var admin = Endpoints()
            .Where(endpoint => endpoint.Metadata.GetOrderedMetadata<IAuthorizeData>()
                .Any(data => data.Policy == "AdminOnly"))
            .Select(Describe)
            .OrderBy(description => description, StringComparer.Ordinal);

        // Assert
        admin.Should().BeEquivalentTo(ApprovedAdminEndpoints);
    }

    private IEnumerable<RouteEndpoint> Endpoints()
    {
        return _factory.Services
            .GetRequiredService<IEnumerable<EndpointDataSource>>()
            .SelectMany(source => source.Endpoints)
            .OfType<RouteEndpoint>();
    }

    private static string Describe(RouteEndpoint endpoint)
    {
        var methods = endpoint.Metadata.GetMetadata<HttpMethodMetadata>()?.HttpMethods;
        var verb = methods is { Count: > 0 } ? string.Join("|", methods.Order()) : "*";

        return $"{verb} /{endpoint.RoutePattern.RawText?.TrimStart('/')}";
    }
}
