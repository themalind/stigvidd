# A reported review or obstacle that is Hidden cannot be edited or deleted by its owner, so its images survive until the decision

Checked 2026-11-29, while reviewing obstacle images (`ContentReportImage` keeps the same
`ImageUrl` paths as the reported `ReviewImage` / `TrailObstacleImage` rows, not copies).

A review said "the report's photos break while it is pending, because the owner can delete
them". That looks right: owner deletes call `MediaFiles.DeleteAsync` with no reference check.
It is mostly wrong, because the owner lookups go through the global `"Moderation"` query
filter and never call `IgnoreQueryFilters`:

- `ReviewRepository.UpdateReviewAsync` and `ReviewRepository.GetReviewByIdentifierAsync`
- `TrailObstacleRepository.GetTrailObstacleByIdentifierAndUserIdAsync`

Once a report hides the content, the owner gets a 404 on edit and delete, and the files stay.

The three paths that **do** still remove the files while a report is pending:

1. `ReportHideOutcome.WithheldReporterDismissed`: the reporter is past
   `DismissedReportsBeforeHideIsWithheld`, so nothing was hidden and the owner can still edit.
2. Obstacle retention: `TrailObstacleRepository.ExpiredObstacles` uses `IgnoreQueryFilters`.
3. Account deletion: `AccountDeletionRepository` bypasses the filter on purpose.

In 2 and 3 the content is gone and `ContentStillExists` is false. Only 1 leaves a broken
image on content that still exists.

Related: [[query-filter-reaches-navigation-aggregates]], [[media-files-are-shared-by-many-image-rows]].
