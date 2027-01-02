// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace Infrastructure.Data;

public class StigViddDbContext(DbContextOptions<StigViddDbContext> options) : DbContext(options)
{
    public DbSet<Trail> Trails { get; set; }
    public DbSet<TrailImage> TrailImages { get; set; }
    public DbSet<TrailLink> TrailLinks { get; set; }
    public DbSet<Review> Reviews { get; set; }
    public DbSet<ReviewImage> ReviewImages { get; set; }
    public DbSet<User> Users { get; set; }
    public DbSet<VisitorInformation> VisitorInformations { get; set; }
    public DbSet<Hike> Hikes { get; set; }
    public DbSet<TrailObstacle> TrailObstacles { get; set; }
    public DbSet<TrailObstacleSolvedVote> TrailObstacleSolvedVotes { get; set; }
    public DbSet<TrailObstacleImage> TrailObstacleImages { get; set; }
    public DbSet<ContentReportImage> ContentReportImages { get; set; }
    public DbSet<Facility> Facilities { get; set; }
    public DbSet<FacilityImage> FacilityImages { get; set; }
    public DbSet<HikeShare> HikeShares { get; set; }
    public DbSet<HikeImage> HikeImages { get; set; }
    public DbSet<HikeTrackTimes> HikeTrackTimes { get; set; }
    public DbSet<HikeMetrics> HikeMetrics { get; set; }
    public DbSet<UserAchievementSettings> UserAchievementSettings { get; set; }
    public DbSet<UserAchievement> UserAchievements { get; set; }
    public DbSet<TrailProgress> TrailProgress { get; set; }
    public DbSet<CompletedTrail> CompletedTrails { get; set; }
    public DbSet<TrailProgressHike> TrailProgressHikes { get; set; }
    public DbSet<SharedWalk> SharedWalks { get; set; }
    public DbSet<NewTrailNotice> NewTrailNotices { get; set; }
    public DbSet<HikeSubmission> HikeSubmissions { get; set; }
    public DbSet<HikeSubmissionImage> HikeSubmissionImages { get; set; }
    public DbSet<TrailContribution> TrailContributions { get; set; }
    public DbSet<ConsentText> ConsentTexts { get; set; }
    public DbSet<TrailContributionLike> TrailContributionLikes { get; set; }
    public DbSet<FriendRequest> FriendRequests { get; set; }
    public DbSet<UserBlock> UserBlocks { get; set; }
    public DbSet<FriendNote> FriendNotes { get; set; }
    public DbSet<UserBan> UserBans { get; set; }
    public DbSet<UserKeycloakMapping> UserKeycloakMappings { get; set; }
    public DbSet<UserPushToken> UserPushTokens { get; set; }
    public DbSet<PendingPushReceipt> PendingPushReceipts { get; set; }
    public DbSet<CityArea> CityAreas { get; set; }
    public DbSet<CityAreaTrailExclusion> CityAreaTrailExclusions { get; set; }
    public DbSet<CityAreaFacilityExclusion> CityAreaFacilityExclusions { get; set; }
    public DbSet<Municipality> Municipalities { get; set; }
    public DbSet<FacilityImportSource> FacilityImportSources { get; set; }
    public DbSet<TrailSourceLink> TrailSourceLinks { get; set; }
    public DbSet<TrailImportSession> TrailImportSessions { get; set; }
    public DbSet<TrailImportProposal> TrailImportProposals { get; set; }
    public DbSet<TrailRelation> TrailRelations { get; set; }
    public DbSet<MailTemplate> MailTemplates { get; set; }
    public DbSet<OutboxEmail> OutboxEmails { get; set; }
    public DbSet<EmailVerificationToken> EmailVerificationTokens { get; set; }
    public DbSet<PasswordResetToken> PasswordResetTokens { get; set; }
    public DbSet<ContentReport> ContentReports { get; set; }
    public DbSet<MediaReprocessJob> MediaReprocessJobs { get; set; }
    public DbSet<MediaReprocessItem> MediaReprocessItems { get; set; }
    public DbSet<Event> Events { get; set; }
    public DbSet<EventParticipant> EventParticipants { get; set; }
    public DbSet<EventInvitation> EventInvitations { get; set; }
    public DbSet<EventImage> EventImages { get; set; }
    public DbSet<EventPost> EventPosts { get; set; }
    public DbSet<EventRoute> EventRoutes { get; set; }
    public DbSet<UserActionLog> UserActionLogs { get; set; }
    public DbSet<DomainEventRecord> DomainEvents { get; set; }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.HasDefaultSchema("dbo");

        modelBuilder.ApplyConfigurationsFromAssembly(typeof(StigViddDbContext).Assembly);

        ConfigureGeometry(modelBuilder);
    }

    private void ConfigureGeometry(ModelBuilder modelBuilder)
    {
        // keep-comment: every geometry column is SRID 4326; Npgsql gets the typmod so the column enforces type and SRID,
        // keep-comment: and SQLite gets the SRID pinned below, since SpatiaLite rejects a 4326 value in its default SRID-0 column
        if (Database.IsNpgsql())
        {
            modelBuilder.Entity<Facility>()
                .Property(f => f.Coordinates)
                .HasColumnType("geometry(Point, 4326)");

            modelBuilder.Entity<TrailObstacle>()
                .Property(to => to.IncidentLocation)
                .HasColumnType("geometry(Point, 4326)");

            // keep-comment: pinned to LineString too, so a stray Point is refused on insert instead of throwing on read
            modelBuilder.Entity<Trail>()
                .Property(t => t.GeoPath)
                .HasColumnType("geometry(LineString, 4326)");

            modelBuilder.Entity<Hike>()
                .Property(h => h.GeoPath)
                .HasColumnType("geometry(LineString, 4326)");

            modelBuilder.Entity<TrailImportProposal>()
                .Property(p => p.FeatureGeometry)
                .HasColumnType("geometry(LineString, 4326)");

            modelBuilder.Entity<HikeSubmission>()
                .Property(s => s.GeoPath)
                .HasColumnType("geometry(LineString, 4326)");

            modelBuilder.Entity<HikeSubmission>()
                .Property(s => s.OriginalGeoPath)
                .HasColumnType("geometry(LineString, 4326)");

            modelBuilder.Entity<TrailProgress>()
                .Property(p => p.Covered)
                .HasColumnType("geometry(MultiLineString, 4326)");

            modelBuilder.Entity<SharedWalk>()
                .Property(w => w.Covered)
                .HasColumnType("geometry(MultiLineString, 4326)");

            // keep-comment: GIST indexes for proximity queries; Npgsql only, SQLite has no "gist" method
            modelBuilder.Entity<Facility>()
                .HasIndex(f => f.Coordinates)
                .HasMethod("gist");

            modelBuilder.Entity<TrailObstacle>()
                .HasIndex(to => to.IncidentLocation)
                .HasMethod("gist");

            modelBuilder.Entity<Trail>()
                .HasIndex(t => t.GeoPath)
                .HasMethod("gist");

            modelBuilder.Entity<CityArea>()
                .Property(a => a.Boundary)
                .HasColumnType("geometry(MultiPolygon, 4326)");

            modelBuilder.Entity<CityArea>()
                .HasIndex(a => a.Boundary)
                .HasMethod("gist");

            modelBuilder.Entity<Event>()
                .Property(e => e.MeetingPoint)
                .HasColumnType("geometry(Point, 4326)");

            modelBuilder.Entity<Event>()
                .Property(e => e.Location)
                .HasColumnType("geometry(Point, 4326)");

            modelBuilder.Entity<Event>()
                .HasIndex(e => e.Location)
                .HasMethod("gist");

            modelBuilder.Entity<EventRoute>()
                .Property(r => r.Path)
                .HasColumnType("geometry(LineString, 4326)");
        }

        // keep-comment: a raw annotation, since this project references no SQLite provider; Npgsql ignores it
        modelBuilder.Entity<Facility>()
            .Property(f => f.Coordinates)
            .HasAnnotation("Sqlite:Srid", 4326);

        modelBuilder.Entity<TrailObstacle>()
            .Property(to => to.IncidentLocation)
            .HasAnnotation("Sqlite:Srid", 4326);

        modelBuilder.Entity<Trail>()
            .Property(t => t.GeoPath)
            .HasAnnotation("Sqlite:Srid", 4326);

        modelBuilder.Entity<Hike>()
            .Property(h => h.GeoPath)
            .HasAnnotation("Sqlite:Srid", 4326);

        modelBuilder.Entity<TrailImportProposal>()
            .Property(p => p.FeatureGeometry)
            .HasAnnotation("Sqlite:Srid", 4326);

        modelBuilder.Entity<HikeSubmission>()
            .Property(s => s.GeoPath)
            .HasAnnotation("Sqlite:Srid", 4326);

        modelBuilder.Entity<HikeSubmission>()
            .Property(s => s.OriginalGeoPath)
            .HasAnnotation("Sqlite:Srid", 4326);

        modelBuilder.Entity<Event>()
            .Property(e => e.MeetingPoint)
            .HasAnnotation("Sqlite:Srid", 4326);

        modelBuilder.Entity<Event>()
            .Property(e => e.Location)
            .HasAnnotation("Sqlite:Srid", 4326);

        modelBuilder.Entity<EventRoute>()
            .Property(r => r.Path)
            .HasAnnotation("Sqlite:Srid", 4326);

        modelBuilder.Entity<CityArea>()
            .Property(a => a.Boundary)
            .HasAnnotation("Sqlite:Srid", 4326);

        modelBuilder.Entity<TrailProgress>()
            .Property(p => p.Covered)
            .HasAnnotation("Sqlite:Srid", 4326);

        modelBuilder.Entity<SharedWalk>()
            .Property(w => w.Covered)
            .HasAnnotation("Sqlite:Srid", 4326);
    }
}
