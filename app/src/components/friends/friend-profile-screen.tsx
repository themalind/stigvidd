// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import AppButton from "@/components/display/app-button";
import Tag from "@/components/display/tag";
import { friendsAtom } from "@/atoms/friends-atoms";
import AlertDialog from "@/components/dialog/alert-dialog";
import EventCard from "@/components/event/event-card";
import { openEvent, PROFILE_STACK_EVENT_ROUTES } from "@/components/event/event-routes";
import { useOrganizerEvents } from "@/hooks/events/useEventQueries";
import ScreenHeader from "@/components/layout/screen-header";
import TabScreen from "@/components/layout/tab-screen";
import ErrorScreen from "@/components/status/error-screen";
import BlockUserDialog from "@/components/friends/block-user-dialog";
import FriendNoteDialog from "@/components/friends/friend-note-dialog";
import FriendNoteText from "@/components/friends/friend-note-text";
import FriendReviewRow from "@/components/friends/friend-review-row";
import FriendsSince from "@/components/friends/friends-since";
import PickHikeDialog from "@/components/friends/pick-hike-dialog";
import PublishedTrailRow from "@/components/friends/published-trail-row";
import TogetherCard from "@/components/friends/together-card";
import UserAvatar from "@/components/friends/user-avatar";
import ListSection from "@/components/layout/list-section";
import LoadingIndicator from "@/components/status/loading-indicator";
import SegmentedControl from "@/components/form/segmented-control";
import SentShareRow from "@/components/shared-hike/sent-share-row";
import SharedHikeRow from "@/components/shared-hike/shared-hike-row";
import { BORDER_RADIUS, SCREEN_PADDING } from "@/constants/constants";
import { OutgoingSharedHike, SharedHike } from "@/data/types";
import { useBlockMutations } from "@/hooks/friends/useBlockMutations";
import { useFriendMutations } from "@/hooks/friends/useFriendMutations";
import { useFriendProfile } from "@/hooks/friends/useFriendProfile";
import { useFriendTitleName } from "@/hooks/friends/useFriendTitleName";
import { useOutgoingShares } from "@/hooks/shared-hikes/useOutgoingShares";
import { useSharedHikes } from "@/hooks/shared-hikes/useSharedHikes";
import { guardedNavigate } from "@/utils/navigation";
import { sharesTo } from "@/utils/share/outgoing-shares";
import { sharesFrom } from "@/utils/share/shares-by-sender";
import { router, useLocalSearchParams } from "expo-router";
import { useAtomValue } from "jotai";
import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, View } from "react-native";
import { Icon, Text, useTheme } from "react-native-paper";

const PROFILE_AVATAR_SIZE = 88;

type ShareDirection = "from" | "to";

type FriendDialog = "note" | "pickHike" | "remove" | "block";

const withCount = (label: string, items: readonly unknown[] | undefined) =>
  items ? `${label} · ${items.length}` : label;

const tally = (lengths: readonly number[]) => ({
  count: lengths.length,
  km: lengths.reduce((sum, km) => sum + (Number.isFinite(km) ? km : 0), 0),
});

export default function FriendProfileScreen() {
  const theme = useTheme();
  const { t } = useTranslation();
  const { identifier } = useLocalSearchParams<{ identifier: string }>();
  const { data: friends, isPending, isError, error, refetch } = useAtomValue(friendsAtom);
  const selectShares = useCallback((hikes: SharedHike[]) => sharesFrom(hikes, identifier), [identifier]);
  const shares = useSharedHikes(selectShares);
  const selectSent = useCallback((hikes: OutgoingSharedHike[]) => sharesTo(hikes, identifier), [identifier]);
  const sent = useOutgoingShares(selectSent);
  const profile = useFriendProfile(friends?.some((f) => f.identifier === identifier) ? identifier : undefined);
  const organized = useOrganizerEvents(identifier);
  const [direction, setDirection] = useState<ShareDirection>("from");
  const [dialog, setDialog] = useState<FriendDialog | null>(null);
  const closeDialog = () => setDialog(null);
  const friendTitleName = useFriendTitleName();
  const { removeFriendMutation, setNoteMutation } = useFriendMutations();
  const { blockMutation } = useBlockMutations();

  const friend = friends?.find((f) => f.identifier === identifier);
  const title = friendTitleName(friend?.title);
  const fromFriend = useMemo(() => tally((shares.data ?? []).map((h) => h.hikeLength)), [shares.data]);
  const fromYou = useMemo(() => tally((sent.data ?? []).map((share) => share.hike.hikeLength)), [sent.data]);

  if (isPending) return <LoadingIndicator />;
  if (isError && !friends) return <ErrorScreen error={error} onRetry={refetch} />;

  const leave = { onSuccess: () => router.back() };

  return (
    <>
      <TabScreen
        contentContainerStyle={s.scrollContent}
        header={<ScreenHeader testID="friend-profile-top-bar" title={friend?.nickName} titleLines={1} />}
      >
        {!friend ? (
          <Text variant="bodyMedium" style={s.notFriend}>
            {t("friends.notFriend")}
          </Text>
        ) : (
          <View style={s.content}>
            <View style={s.identity}>
              <UserAvatar name={friend.nickName} seed={friend.identifier} size={PROFILE_AVATAR_SIZE} />
              <Text variant="headlineSmall" style={s.name}>
                {friend.nickName}
              </Text>
              {title && (
                <View>
                  <Tag tone="tertiary" label={title} />
                </View>
              )}
              {friend.friendsSince && <FriendsSince since={friend.friendsSince} />}
              {friend.note ? (
                <Pressable
                  testID="edit-note"
                  accessibilityRole="button"
                  accessibilityHint={t("friends.editNote")}
                  onPress={() => setDialog("note")}
                  style={({ pressed }) => [
                    s.noteChip,
                    { borderColor: theme.colors.outlineVariant },
                    pressed && s.pressed,
                  ]}
                >
                  <FriendNoteText note={friend.note} size="medium" />
                  <Icon source="pencil-outline" size={16} color={theme.colors.onSurfaceVariant} />
                </Pressable>
              ) : (
                <AppButton testID="add-note" mode="text" icon="note-plus-outline" onPress={() => setDialog("note")}>
                  {t("friends.addNote")}
                </AppButton>
              )}
            </View>

            <AppButton
              testID="share-hike-with"
              mode="contained"
              icon="share-variant-outline"
              onPress={() => setDialog("pickHike")}
            >
              {t("friends.shareHikeWith", { name: friend.nickName })}
            </AppButton>

            <TogetherCard name={friend.nickName} fromFriend={fromFriend} fromYou={fromYou} />

            <SegmentedControl
              testID="share-direction"
              value={direction}
              onChange={setDirection}
              options={[
                { value: "from", label: withCount(t("friends.tabFrom", { name: friend.nickName }), shares.data) },
                { value: "to", label: withCount(t("friends.tabTo"), sent.data) },
              ]}
            />

            {direction === "from" ? (
              <ListSection
                testID="friend-shares"
                title={t("friends.sharedByFriend", { name: friend.nickName })}
                icon="routes"
                items={shares.data}
                keyOf={(hike) => hike.hikeIdentifier}
                renderItem={(hike) => <SharedHikeRow hike={hike} showSharedBy={false} />}
                isPending={shares.isLoading}
                isError={shares.isError && !shares.data}
                errorText={t("friends.sharesError")}
                onRetry={() => shares.refetch()}
                emptyText={t("friends.noSharesFrom", { name: friend.nickName })}
              />
            ) : (
              <ListSection
                testID="sent-shares"
                title={t("friends.sharedWithFriend", { name: friend.nickName })}
                icon="send-outline"
                items={sent.data}
                keyOf={(share) => share.hike.hikeIdentifier}
                renderItem={(share) => <SentShareRow share={share} />}
                isPending={sent.isLoading}
                isError={sent.isError && !sent.data}
                errorText={t("friends.sharesError")}
                onRetry={() => sent.refetch()}
                emptyText={t("friends.noSharesTo", { name: friend.nickName })}
              />
            )}

            <ListSection
              testID="published-trails"
              title={t("friends.publishedTrails", { name: friend.nickName })}
              icon="map-outline"
              items={profile.data?.publishedTrails}
              keyOf={(trail) => trail.identifier}
              renderItem={(trail) => <PublishedTrailRow trail={trail} />}
              isPending={profile.isLoading}
              isError={profile.isError && !profile.data}
              errorText={t("friends.profileError")}
              onRetry={() => profile.refetch()}
            />

            <ListSection
              testID="friend-events"
              title={t("events.arranges", { name: friend.nickName })}
              icon="calendar-month-outline"
              items={organized.data}
              keyOf={(event) => event.identifier}
              renderItem={(event) => (
                <EventCard
                  event={event}
                  onPress={(eventIdentifier) => openEvent(PROFILE_STACK_EVENT_ROUTES, eventIdentifier)}
                />
              )}
              isPending={organized.isLoading}
              isError={organized.isError && !organized.data}
              errorText={t("events.loadError")}
              onRetry={() => organized.refetch()}
            />

            <ListSection
              testID="friend-reviews"
              title={withCount(t("friends.reviewsBy", { name: friend.nickName }), profile.data?.reviews)}
              icon="star-outline"
              items={profile.data?.reviews}
              keyOf={(review) => review.identifier}
              renderItem={(review) => <FriendReviewRow review={review} />}
              isPending={profile.isLoading}
              isError={profile.isError && !profile.data}
              errorText={t("friends.profileError")}
              onRetry={() => profile.refetch()}
              emptyText={t("friends.noReviews", { name: friend.nickName })}
            />

            <View style={s.dangerZone}>
              <AppButton
                testID="remove-friend"
                mode="text"
                icon="account-remove-outline"
                textColor={theme.colors.error}
                onPress={() => setDialog("remove")}
                disabled={removeFriendMutation.isPending}
              >
                {t("friends.removeFriend")}
              </AppButton>
              <AppButton
                testID="block-friend"
                mode="text"
                icon="cancel"
                textColor={theme.colors.error}
                onPress={() => setDialog("block")}
                disabled={blockMutation.isPending}
              >
                {t("friends.block")}
              </AppButton>
            </View>
          </View>
        )}
      </TabScreen>

      {friend && (
        <>
          <AlertDialog
            visible={dialog === "remove"}
            onDismiss={closeDialog}
            onConfirm={() => {
              removeFriendMutation.mutate(friend.identifier, leave);
              closeDialog();
            }}
            title={t("friends.removeTitle")}
            infoText={[t("friends.removeInfo", { name: friend.nickName }), t("friends.removeContinue")]}
            cancelText={t("common.cancel")}
            confirmText={t("friends.remove")}
            icon="account-remove-outline"
            tone="danger"
          />
          <FriendNoteDialog
            visible={dialog === "note"}
            nickName={friend.nickName}
            note={friend.note}
            onDismiss={closeDialog}
            onSave={(note) => setNoteMutation.mutate({ identifier: friend.identifier, note })}
          />
          <PickHikeDialog
            visible={dialog === "pickHike"}
            nickName={friend.nickName}
            onDismiss={closeDialog}
            onPick={(hike) => {
              closeDialog();
              guardedNavigate(() =>
                router.navigate({
                  pathname: "/(tabs)/(profile-stack)/hike/[identifier]",
                  params: { identifier: hike.identifier, shareWith: friend.nickName },
                }),
              );
            }}
          />
          <BlockUserDialog
            user={dialog === "block" ? friend : null}
            onDismiss={closeDialog}
            onConfirm={(user) => blockMutation.mutate(user.identifier, leave)}
          />
        </>
      )}
    </>
  );
}

const s = StyleSheet.create({
  scrollContent: {
    paddingTop: 8,
    paddingBottom: 32,
  },
  content: {
    paddingHorizontal: SCREEN_PADDING,
    gap: 20,
  },
  identity: {
    alignItems: "center",
    gap: 10,
  },
  name: {
    fontFamily: "Inter_600SemiBold",
  },
  noteChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    maxWidth: "90%",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderRadius: BORDER_RADIUS,
  },
  pressed: {
    opacity: 0.7,
  },
  notFriend: {
    textAlign: "center",
    padding: SCREEN_PADDING,
    opacity: 0.6,
  },
  dangerZone: {
    flexDirection: "row",
    justifyContent: "center",
    flexWrap: "wrap",
    gap: 16,
  },
});
