// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.DomainEvents;
using Core.Interfaces.Services;
using Core.Services;
using Core.Telemetry;
using Infrastructure;
using Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging;
using System.Net.Http.Headers;
using System.Text;
using WebDav;

namespace Core;

public static class ServiceCollectionExtensions
{
    public static void AddStigVidd(this IServiceCollection services, string connectionString)
    {
        if (string.IsNullOrWhiteSpace(connectionString))
        {
            throw new ArgumentNullException(nameof(connectionString), "Connection string cannot be null or empty.");
        }

        services.AddDbContextFactory<StigViddDbContext>(o =>
        {
            o.UseNpgsql(connectionString, pgsqlOptions =>
            {
                pgsqlOptions.UseNetTopologySuite();
            });
        });

        // Bra att börja med transient. Märker man att en annan livstid behövs är det lättare att ändra till längre livstid än kortare.
        // Transient: En ny instans skapas varje gång tjänsten begärs. Garbage collected när den inte längre används.

        // Repositories
        // NOTE: IKeycloakUserClient (used by KeycloakAdminRepository) is registered in KeycloakAdminClientExtensions
        // via AddKeycloakAdminHttpClient before AddStigVidd is called.
        services.AddTransient<IKeycloakAdminRepository, KeycloakAdminRepository>();
        services.AddTransient<ITrailRepository, TrailRepository>();
        services.AddTransient<IUserRepository, UserRepository>();
        services.AddTransient<IAccountDeletionRepository, AccountDeletionRepository>();
        services.AddTransient<IReviewRepository, ReviewRepository>();
        services.AddTransient<IHikeRepository, HikeRepository>();
        services.AddTransient<IHikeSubmissionRepository, HikeSubmissionRepository>();
        services.AddTransient<ITrailObstacleRepository, TrailObstacleRepository>();
        services.AddTransient<IFacilityRepository, FacilityRepository>();
        services.AddTransient<IHikeShareRepository, HikeShareRepository>();
        services.AddTransient<IHikeShareRecipientRepository, HikeShareRecipientRepository>();
        services.AddTransient<IFriendRepository, FriendRepository>();
        services.AddTransient<IUserBlockRepository, UserBlockRepository>();
        services.AddTransient<IUserPushTokenRepository, UserPushTokenRepository>();
        services.AddTransient<IPendingPushReceiptRepository, PendingPushReceiptRepository>();
        services.AddTransient<IMediaRepository, MediaRepository>();
        services.AddTransient<IMediaReprocessRepository, MediaReprocessRepository>();
        services.AddTransient<ICityAreaRepository, CityAreaRepository>();
        services.AddTransient<IMunicipalityRepository, MunicipalityRepository>();
        services.AddTransient<IFacilityImportSourceRepository, FacilityImportSourceRepository>();
        services.AddTransient<ITrailImportRepository, TrailImportRepository>();
        services.AddTransient<IMailTemplateRepository, MailTemplateRepository>();
        services.AddTransient<IMailOutboxRepository, MailOutboxRepository>();
        services.AddTransient<IEmailVerificationTokenRepository, EmailVerificationTokenRepository>();
        services.AddTransient<IPasswordResetTokenRepository, PasswordResetTokenRepository>();
        services.AddTransient<IContentReportRepository, ContentReportRepository>();
        services.AddSingleton<IReportableContentHandler, Core.Repositories.Reporting.ReviewReportHandler>();
        services.AddSingleton<IReportableContentHandler, Core.Repositories.Reporting.TrailObstacleReportHandler>();
        services.AddSingleton<IReportableContentHandler, Core.Repositories.Reporting.HikeImageReportHandler>();
        services.AddSingleton<IReportableContentHandler, Core.Repositories.Reporting.EventReportHandler>();
        services.AddSingleton<IReportableContentHandler, Core.Repositories.Reporting.EventPostReportHandler>();
        services.AddSingleton<IReportableContentHandler, Core.Repositories.Reporting.EventImageReportHandler>();
        services.AddSingleton<Core.Repositories.Reporting.ReportableContentHandlers>();
        services.AddTransient<IAdminDashboardRepository, AdminDashboardRepository>();
        services.AddTransient<IEventRepository, Core.Repositories.Events.EventRepository>();
        services.AddTransient<IEventParticipantRepository, Core.Repositories.Events.EventParticipantRepository>();
        services.AddTransient<IEventInvitationRepository, Core.Repositories.Events.EventInvitationRepository>();
        services.AddTransient<IEventPostRepository, Core.Repositories.Events.EventPostRepository>();
        services.AddTransient<IEventImageRepository, Core.Repositories.Events.EventImageRepository>();
        services.AddTransient<IAccountDeletionStep, Core.Repositories.Events.EventAccountDeletionStep>();
        services.AddTransient<IDomainEventRepository, DomainEventRepository>();

        // Services
        services.AddTransient<ITrailService, TrailService>();
        services.AddTransient<IUserService, UserService>();
        services.AddTransient<IUserLookupService, UserLookupService>();
        services.AddTransient<IReviewService, ReviewService>();
        Core.Services.Events.EventLimits.Register(services);
        services.AddTransient<Core.Services.Events.EventLoader>();
        services.AddTransient<IEventService, Core.Services.Events.EventService>();
        services.AddTransient<IEventParticipationService, Core.Services.Events.EventParticipationService>();
        services.AddTransient<IEventInvitationService, Core.Services.Events.EventInvitationService>();
        services.AddTransient<IEventBoardService, Core.Services.Events.EventBoardService>();
        services.AddTransient<IEventImageService, Core.Services.Events.EventImageService>();
        services.AddTransient<IWebDavService, WebDavService>();
        services.AddTransient<IImageProcessingService, ImageProcessingService>();
        services.AddTransient<IMediaUploadService, MediaUploadService>();
        services.AddTransient<IMediaService, MediaService>();
        services.AddTransient<IMediaReprocessService, MediaReprocessService>();
        services.AddSingleton<IMediaReprocessQueue, MediaReprocessQueue>();
        services.AddTransient<MediaReprocessItemProcessor>();
        services.AddTransient<IDataTransferService, DataTransferService>();
        services.AddSingleton<IMaintenanceGate, MaintenanceGate>();
        services.AddTransient<IHikeService, HikeService>();
        services.AddTransient<IHikeSubmissionService, HikeSubmissionService>();
        services.AddTransient<ITrailObstaclesService, TrailObstaclesService>();
        services.AddTransient<IFacilityService, FacilityService>();
        services.AddTransient<IFacilityImportService, FacilityImportService>();
        services.AddTransient<IFacilityImportSourceService, FacilityImportSourceService>();
        services.AddTransient<HikeShareDistributor>();
        services.AddTransient<IHikeShareService, HikeShareService>();
        services.AddTransient<IHikeShareRecipientService, HikeShareRecipientService>();
        services.AddTransient<IFriendService, FriendService>();
        services.AddTransient<IFriendProfileService, FriendProfileService>();
        services.AddTransient<IUserBlockService, UserBlockService>();
        services.AddTransient<IAdminUserService, AdminUserService>();
        services.AddTransient<IUserKeycloakMappingService, UserKeycloakMappingService>();
        services.AddTransient<IUserKeycloakMappingRepository, UserKeycloakMappingRepository>();
        services.AddTransient<ICityAreaService, CityAreaService>();
        services.AddTransient<ICityAreaMembershipService, CityAreaMembershipService>();
        services.AddTransient<IMunicipalityService, MunicipalityService>();
        services.AddTransient<ITrailImportAnalysisService, TrailImportAnalysisService>();
        services.AddTransient<ITrailImportService, TrailImportService>();
        services.AddTransient<ITrailImportFileStore, TrailImportFileStore>();
        services.AddTransient<IContentReportService, ContentReportService>();
        services.AddTransient<IAdminDashboardService, AdminDashboardService>();

        // Singleton: the queue is the handover point between the upload request and the worker.
        services.AddSingleton<ITrailImportAnalysisQueue, TrailImportAnalysisQueue>();

        services.AddTransient<IMailTemplateRenderer, MailTemplateRenderer>();
        services.AddTransient<IMailOutboxService, MailOutboxService>();
        services.AddTransient<IEmailVerificationService, EmailVerificationService>();
        services.AddTransient<IPasswordResetService, PasswordResetService>();
        services.AddTransient<IAccountRegistrationService, AccountRegistrationService>();
        services.AddTransient<IWelcomeMailService, WelcomeMailService>();

        // The admin editor. The catalogue is the declared set of placeholders per
        // template key; MailTemplateCatalogTests keeps it honest against the call sites.
        services.AddTransient<IMailTemplateCatalog, MailTemplateCatalog>();
        services.AddTransient<IMailTemplateAdminService, MailTemplateAdminService>();

        // Reading and managing the queue itself. Separate from IMailOutboxService, which is the
        // send path every caller depends on.
        services.AddTransient<IMailOutboxAdminService, MailOutboxAdminService>();

        // Singleton for the same reason: the handover point between a caller queueing mail and
        // the dispatcher draining it. Unlike the import queue this one is only a hint — the
        // OutboxEmails table is what survives a restart.
        services.AddSingleton<IMailOutboxQueue, MailOutboxQueue>();

        services.AddTransient<IDomainEventPublisher, DomainEventPublisher>();
        services.AddTransient<IDomainEventProcessor, DomainEventProcessor>();
        services.AddSingleton<DomainEventDispatchLoop>();
        services.AddSingleton<IDomainEventSignal, DomainEventSignal>();

        var coreAssembly = typeof(ServiceCollectionExtensions).Assembly;

        foreach (var implementation in coreAssembly.GetTypes().Where(t => t is { IsClass: true, IsAbstract: false, IsGenericTypeDefinition: false }))
        {
            foreach (var handlerInterface in implementation.GetInterfaces().Where(i => i.IsGenericType && i.GetGenericTypeDefinition() == typeof(IDomainEventHandler<>)))
                services.AddTransient(handlerInterface, implementation);
        }

        // Scanned here, not lazily: ValidateOnBuild never runs a constructor, so only an eager scan fails the host on a duplicate event name. keep-comment: why this is not a factory registration
        services.AddSingleton(DomainEventRegistry.Scan(coreAssembly));

        // Instruments only, and registered unconditionally on purpose: creating a Meter starts no
        // thread and registers nothing with OpenTelemetry, so this costs a laptop, CI and every
        // WebApplicationFactory host nothing. EXPORT stays opt-in in TelemetryExtensions, which
        // registers no providers at all without Otlp:Endpoint. Singleton because a Meter owns its
        // instruments — one per request would leak.
        services.AddSingleton<StigviddMetrics>();

        // No Smtp:Host means mail is not configured here: local development, the test suite,
        // or a partial stack that runs no mail server. Log it rather than send it. The API
        // must never fail to start over mail, so this is a fallback and not a throw.
        services.AddTransient<IMailSender>(sp =>
        {
            var config = sp.GetRequiredService<IConfiguration>();

            return string.IsNullOrWhiteSpace(config["Smtp:Host"])
                ? new LoggingMailSender(sp.GetRequiredService<ILogger<LoggingMailSender>>())
                : new SmtpMailSender(config, sp.GetRequiredService<ILogger<SmtpMailSender>>());
        });
        services.TryAddSingleton(TimeProvider.System);
        services.AddHttpClient<IPushNotificationService, ExpoPushService>(c => c.BaseAddress = new Uri("https://exp.host"));
        services.AddSingleton<IPushQueue, Core.Services.Push.PushQueue>();

        services.AddTransient<Func<IWebDavClient>>(sp =>
        {
            var config = sp.GetRequiredService<IConfiguration>();
            var baseUrl = config["WebDav:BaseUrl"] ?? throw new InvalidOperationException("WebDav:BaseUrl configuration is missing");
            var userName = config["WebDav:Username"] ?? throw new InvalidOperationException("WebDav:Username configuration is missing");
            var password = config["WebDav:Password"] ?? throw new InvalidOperationException("WebDav:Password configuration is missing");

            // Preemptive Basic auth: send the Authorization header on the first request instead of
            // waiting for a 401 challenge. The challenge flow resends the request body after the 401,
            // which intermittently gets the connection reset mid-upload on large PUTs.
            var basicAuth = Convert.ToBase64String(Encoding.UTF8.GetBytes($"{userName}:{password}"));

            return () =>
            {
                var httpClient = new HttpClient { BaseAddress = new Uri(baseUrl) };
                httpClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Basic", basicAuth);

                return new WebDavClient(httpClient);
            };
        });

        // Factories
        services.AddTransient<TrailResponseFactory>();
        services.AddSingleton<TrailContributionRanking>();
        services.AddMemoryCache();
        services.AddTransient<UserResponseFactory>();
        services.AddTransient<ReviewResponseFactory>();
        services.AddTransient<HikeResponseFactory>();
        services.AddTransient<TrailObstaclesResponseFactory>();
        services.AddTransient<FacilityResponseFactory>();
        services.AddTransient<FacilityImportResponseFactory>();
        services.AddTransient<FacilityImportSourceResponseFactory>();
        services.AddTransient<CityAreaResponseFactory>();
        services.AddTransient<MunicipalityResponseFactory>();
        services.AddTransient<TrailImportResponseFactory>();
        services.AddTransient<ContentReportResponseFactory>();
        services.AddTransient<MailTemplateResponseFactory>();
        services.AddTransient<MailOutboxResponseFactory>();
        services.AddTransient<EventResponseFactory>();

        services.AddTransient<IDbMigrationRunner, DbMigrationRunner>();
    }
}