import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

const tables = [
  "works",
  "continuities",
  "chapters",
  "sources",
  "entities",
  "worldlines",
  "entity_facts",
  "relationships",
  "events",
  "worldline_transitions",
  "event_links",
  "event_participants",
  "event_locations",
  "reports",
  "cms_revisions",
];

function localUrl(value) {
  const url = new URL(value);
  assert.ok(
    url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) && !url.username && !url.password,
    "This test only accepts a local HTTP endpoint",
  );
  return url;
}

function headers(apiKey, token) {
  return {
    ...(apiKey && { apikey: apiKey }),
    ...(token && { Authorization: `Bearer ${token}` }),
    "Content-Type": "application/json",
  };
}

async function expectDenied(response, status) {
  assert.equal(response.status, status, "PostgREST must reject direct table access");
  assert.equal((await response.json()).code, "42501", "The rejection must come from database privileges");
}

async function createTestUser(t, apiUrl, anonKey, serviceKey) {
  const email = `duckhoo-${randomUUID()}@example.com`;
  const password = `Local-${randomUUID()}!`;
  const adminUrl = new URL("/auth/v1/admin/users", apiUrl);
  const serviceHeaders = headers(serviceKey, serviceKey);
  const created = await fetch(adminUrl, {
    method: "POST",
    headers: serviceHeaders,
    body: JSON.stringify({ email, password, email_confirm: true }),
  });
  assert.ok(created.ok, `Local Auth user creation failed (${created.status})`);
  const { id } = await created.json();
  assert.ok(id, "Local Auth must return the temporary user ID");
  t.after(async () => {
    const deleted = await fetch(new URL(`${adminUrl.pathname}/${id}`, apiUrl), {
      method: "DELETE",
      headers: serviceHeaders,
    });
    assert.ok(deleted.ok, `Local Auth cleanup failed (${deleted.status})`);
  });

  const login = await fetch(new URL("/auth/v1/token?grant_type=password", apiUrl), {
    method: "POST",
    headers: headers(anonKey, anonKey),
    body: JSON.stringify({ email, password }),
  });
  assert.ok(login.ok, `Local Auth login failed (${login.status})`);
  const { access_token: accessToken, user } = await login.json();
  assert.equal(user?.role, "authenticated");
  assert.ok(accessToken, "Local Auth must issue a signed user access token");
  return accessToken;
}

test("content tables are available to the server but deny direct browser REST access", async (t) => {
  const apiUrl = localUrl(process.env.API_URL ?? "http://127.0.0.1:54321");
  const restUrl = localUrl(process.env.DUCKHOO_TEST_REST_URL ?? new URL("/rest/v1/", apiUrl));
  assert.ok(restUrl.pathname.endsWith("/"), "The REST endpoint must end with a slash");
  const anonKey = process.env.ANON_KEY;
  const serviceKey = process.env.SERVICE_ROLE_KEY;
  const suppliedToken = process.env.DUCKHOO_TEST_USER_JWT;
  assert.ok(serviceKey, "Pass SERVICE_ROLE_KEY from the local Supabase instance");
  assert.ok(anonKey || (process.env.DUCKHOO_TEST_REST_URL && suppliedToken), "Pass the local ANON_KEY");
  const token = suppliedToken ?? await createTestUser(t, apiUrl, anonKey, serviceKey);

  const serverHeaders = headers(serviceKey, serviceKey);
  const browserRoles = [
    { name: "anon", headers: headers(anonKey), status: 401 },
    { name: "authenticated", headers: headers(anonKey, token), status: 403 },
  ];

  for (const table of tables) {
    await t.test(`${table} rejects both public roles`, async () => {
      const url = new URL(`${table}?select=id&limit=1`, restUrl);
      const control = await fetch(url, { headers: serverHeaders });
      assert.equal(control.status, 200, `${table} must be reachable using the server role`);
      await control.json();
      for (const role of browserRoles) {
        await expectDenied(await fetch(url, { headers: role.headers }), role.status);
      }
    });
  }

  await t.test("browser roles cannot write to works", async (writeTest) => {
    const slug = `w103-rest-test-${randomUUID()}`;
    const url = new URL("works", restUrl);
    const body = JSON.stringify({ slug, title: "로컬 REST 검증", type: "webtoon" });

    writeTest.after(async () => {
      const filteredUrl = new URL(`works?slug=eq.${slug}`, restUrl);
      const response = await fetch(filteredUrl, { method: "DELETE", headers: serverHeaders });
      assert.ok(response.ok, `Test row cleanup failed (${response.status})`);
    });

    for (const role of browserRoles) {
      await expectDenied(await fetch(url, { method: "POST", headers: role.headers, body }), role.status);
    }
    const control = await fetch(url, { method: "POST", headers: serverHeaders, body });
    assert.equal(control.status, 201, "The server role must be able to create a draft");
  });
});
