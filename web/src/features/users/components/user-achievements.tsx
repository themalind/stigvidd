// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useSuspenseQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { ToneBadge } from "@/components/tone-badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useRecalculateAchievements, userAchievementsQueryOptions } from "@/features/users/api/user-achievements";
import { formatDateTime } from "@/utils/format";
import { EmptyTab } from "./statistics-tab";

export function UserAchievements({ identifier }: { identifier: string }) {
  const { data } = useSuspenseQuery(userAchievementsQueryOptions(identifier));
  const recalculate = useRecalculateAchievements();

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <ToneBadge tone={data.enabled ? "ok" : "muted"}>
          <span data-testid="achievements-state">{data.enabled ? "Achievements on" : "Achievements off"}</span>
        </ToneBadge>
        <Button
          variant="outline"
          size="sm"
          data-testid="recalculate-achievements"
          disabled={!data.enabled || recalculate.isPending}
          title={data.enabled ? undefined : "Nothing is evaluated while the user has achievements off."}
          onClick={() => recalculate.mutate(identifier)}
        >
          {recalculate.isPending && <Loader2 className="animate-spin" />}
          Recalculate
        </Button>
      </div>

      {data.achievements.length === 0 ? (
        <EmptyTab>No achievements unlocked.</EmptyTab>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Achievement</TableHead>
              <TableHead>Unlocked</TableHead>
              <TableHead className="text-right">Km at unlock</TableHead>
              <TableHead>Seen</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.achievements.map((achievement) => (
              <TableRow key={achievement.key} data-testid="achievement-row">
                <TableCell className="font-mono text-xs">{achievement.key}</TableCell>
                <TableCell>{formatDateTime(achievement.unlockedAt)}</TableCell>
                <TableCell className="text-right">{achievement.kmTotalAtUnlock.toFixed(1)}</TableCell>
                <TableCell>{formatDateTime(achievement.seenAt)}</TableCell>
                <TableCell>
                  {achievement.backdated && (
                    <ToneBadge tone="muted" title="Unlocked by a recalculation or when turned on, not by a walk.">
                      Backdated
                    </ToneBadge>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
