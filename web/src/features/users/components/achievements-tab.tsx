// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useState, type SubmitEvent } from "react";
import { Loader2, Search } from "lucide-react";
import type { AdminUserMatchResponse } from "@/api/generated/model";
import { QueryBoundary } from "@/components/query-boundary";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useFindUsers } from "@/features/users/api/user-achievements";
import { EmptyTab } from "./statistics-tab";
import { UserAchievements } from "./user-achievements";

export function AchievementsTab() {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<AdminUserMatchResponse | null>(null);
  const find = useFindUsers();
  const matches = find.data;

  function submit(event: SubmitEvent) {
    event.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;

    setSelected(null);
    find.mutate(trimmed, {
      onSuccess: (found) => setSelected(found.length === 1 ? (found[0] ?? null) : null),
    });
  }

  return (
    <div className="flex flex-col gap-4 pt-2">
      <form onSubmit={submit} className="flex max-w-lg gap-2">
        <Input
          data-testid="user-lookup"
          aria-label="Nickname or e-mail"
          placeholder="Exact nickname or e-mail"
          autoComplete="off"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <Button type="submit" data-testid="user-lookup-submit" disabled={find.isPending || !query.trim()}>
          {find.isPending ? <Loader2 className="animate-spin" /> : <Search />}
          Find
        </Button>
      </form>

      {matches?.length === 0 && <EmptyTab>No account has that nickname or e-mail.</EmptyTab>}

      {matches && matches.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {matches.map((match) => (
            <Button
              key={match.identifier}
              variant={selected?.identifier === match.identifier ? "default" : "outline"}
              size="sm"
              data-testid="user-match"
              onClick={() => setSelected(match)}
            >
              {match.nickName}
            </Button>
          ))}
        </div>
      )}

      {selected && (
        <section className="flex flex-col gap-2">
          <h3 data-testid="selected-user" className="font-medium">
            {selected.nickName}
          </h3>
          <QueryBoundary resetKeys={[selected.identifier]}>
            <UserAchievements identifier={selected.identifier} />
          </QueryBoundary>
        </section>
      )}
    </div>
  );
}
