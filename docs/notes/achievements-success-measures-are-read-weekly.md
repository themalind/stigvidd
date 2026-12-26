<!--
SPDX-FileCopyrightText: 2026 The Stigvidd Authors
SPDX-License-Identifier: AGPL-3.0-or-later
-->

# Achievements' success measures are read weekly, because app events live 7 days

The goal is that achievements make walking more fun for those who already walk, not that people walk
more (decided 2026-12-06). So the measures ask whether people turn achievements on, keep them on and
look at them. They do not ask how many hikes anyone saves. `UserAchievementSettings.FirstEnabledAt` is
stored only so the dashboard can show how many are new this week, not for a per-person before/after
comparison. The measures were set before launch (issue 18), so a result cannot be argued
into success afterwards.

## Why weekly

`stigvidd_app_events` is on the 7-day global retention (see [observability](../observability.md)), so a
monthly figure has to be summed from weekly readings written down somewhere else. The events also carry
no user id (rule 2 in `app/src/services/event-catalogue.ts`). A turn-on and a later turn-off by the same
person cannot be joined, so turn-offs per turn-on is a ratio of counts, never a per-person figure. The
events only cover people who gave analytics consent, so they are a sample.

## The measures

| measure | source | working when |
| --- | --- | --- |
| share of active walkers who turn achievements on | the admin dashboard's "Achievements on" card (`AdminDashboardRepository.GetAchievementCountsAsync`: `Enabled`, new by `FirstEnabledAt`, walkers by `Hikes.CreatedAt` in the last 30 days) | at least 25 % after three months |
| turn-offs per turn-on | `stigvidd_app_events`, weekly counts of `achievements.turned_on` and `achievements.turned_off` | under 0.2 over a month |
| delete-everything share | `achievements.turned_off` with `deleted = true` | under half of the turn-offs |
| page opened per turn-on | `achievements.page_opened` against `achievements.turned_on` | the page is visited at all after turning on |

The thresholds are rough guides for a hobby project, not targets.

`achievements.badge_unlocked` is no measure. It shows which categories (`category`) people unlock badges in, once
per badge family and celebrated walk, when the popup is closed. Badges given for earlier walks are not counted.

## Reading the events

```sql
SELECT event, deleted, count(*) AS n
FROM stigvidd_app_events
WHERE event LIKE 'achievements.%'
GROUP BY event, deleted
```

Run it in the `openobserve` MCP (production org), over the last 7 days. Never select `_timestamp, *`.
