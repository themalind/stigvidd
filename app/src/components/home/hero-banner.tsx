// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import AppIcon from "@/components/display/app-icon";
import { SCREEN_TOP_GAP } from "@/constants/constants";
import { useCityName } from "@/hooks/location/useCityName";
import { useWeather } from "@/hooks/location/useWeather";
import { subscribeToAppState } from "@/services/app-visibility";
import { MaterialIcons } from "@expo/vector-icons";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSyncExternalStore } from "react";
import { StyleSheet, View } from "react-native";
import { Text, useTheme } from "react-native-paper";
import { useTranslation } from "react-i18next";

function getWeatherIcon(code: number): keyof typeof Ionicons.glyphMap {
  if (code === 1) return "sunny";
  if (code <= 3) return "partly-sunny";
  if (code <= 6) return "cloudy";
  if (code === 7) return "cloud";
  if (code === 11 || code === 21) return "thunderstorm";
  if ((code >= 15 && code <= 17) || code >= 25) return "snow";
  return "rainy";
}

interface Props {
  lat?: number;
  lon?: number;
}

const currentHour = () => new Date().getHours();

export default function HeroBanner({ lat, lon }: Props) {
  const theme = useTheme();
  const { t } = useTranslation();
  const { data: weather } = useWeather(lat, lon);
  const { data: cityName, isPending: cityPending } = useCityName(lat, lon);
  const hasLocation = lat != null && lon != null;
  // keep-comment: null hides the row while geocoding, so the pin never sits there without a caption
  const locationLabel = hasLocation && cityPending ? null : (cityName ?? t("home.locationUnknown"));

  // keep-comment: read again when the app comes back, since nothing else re-renders the banner then
  const h = useSyncExternalStore(subscribeToAppState, currentHour);

  function getGreeting(): string {
    if (h >= 5 && h < 10) return t("home.greetingMorning");
    if (h >= 10 && h < 18) return t("home.greetingDay");
    if (h >= 18 && h < 22) return t("home.greetingEvening");
    return t("home.greetingNight");
  }

  return (
    <View testID="hero-banner" style={[s.hero, { backgroundColor: theme.colors.surfaceVariant }]}>
      <AppIcon size={44} />
      <View testID="hero-banner-text" style={s.left}>
        <Text style={[s.greeting, { color: theme.colors.onSurface }]}>{getGreeting()}!</Text>
        <Text style={[s.subtitle, { color: theme.colors.onSurfaceVariant }]}>{t("home.readyForWalk")}</Text>
      </View>
      <View testID="hero-banner-aside" style={s.rightColumn}>
        {weather && (
          <View testID="hero-banner-weather" style={s.right}>
            <Ionicons name={getWeatherIcon(weather.symbolCode)} size={30} color={theme.colors.onSurfaceVariant} />
            <Text style={[s.temp, { color: theme.colors.onSurface }]}>{weather.temperature}°</Text>
          </View>
        )}
        {locationLabel && (
          <View testID="hero-banner-location" style={s.location}>
            <MaterialIcons name="location-pin" size={15} color={theme.colors.onSurfaceVariant} />
            <Text style={{ color: theme.colors.onSurface }}>{locationLabel}</Text>
          </View>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  hero: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingTop: SCREEN_TOP_GAP,
    paddingBottom: 20,
    paddingHorizontal: 18,
  },
  rightColumn: {
    flexDirection: "column",
    alignItems: "center",
    gap: 4,
  },
  location: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  left: {
    flex: 1,
    gap: 6,
  },
  right: {
    alignItems: "center",
    flexDirection: "row",
    gap: 5,
  },
  greeting: {
    fontSize: 22,
    fontWeight: "700",
  },
  subtitle: {
    fontSize: 13,
  },
  temp: {
    fontSize: 20,
    fontWeight: "600",
  },
});
