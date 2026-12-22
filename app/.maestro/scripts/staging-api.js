// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0

/* global http, json, output */

// Gives the other scripts output.staging.signIn(), and the flows output.trail, the trail they test on.
// The addresses are fixed, so production is never touched.
const LOGIN = "https://auth.stigvidd.se/realms/stigvidd-staging/protocol/openid-connect/token";
const API = "https://staging.api.stigvidd.se/api/v1";

function check(response, what) {
  if (!response.ok) throw new Error(what + " answered " + response.status);
  return response;
}

function signIn(email, password) {
  const login = check(
    http.post(LOGIN, {
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body:
        "grant_type=password&client_id=stigvidd-app&scope=openid&username=" +
        encodeURIComponent(email) +
        "&password=" +
        encodeURIComponent(password),
    }),
    "The login",
  );
  const headers = {
    Authorization: "Bearer " + json(login.body).access_token,
    "Content-Type": "application/json",
  };

  return {
    read: (path) => json(check(http.get(API + path, { headers }), "GET " + path).body),
    create: (path, body) => check(http.post(API + path, { headers, body: JSON.stringify(body) }), "POST " + path),
    update: (path) => check(http.put(API + path, { headers, body: "{}" }), "PUT " + path),
    remove: (path) => check(http.delete(API + path, { headers }), "DELETE " + path),
  };
}

output.staging = { signIn };
output.trail = { identifier: "37198c6c-5e6b-46d0-83df-23d6f6adf1f7", name: "Algutstorp Hallonstigen" };
