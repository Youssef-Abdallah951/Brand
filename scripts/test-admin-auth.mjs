import assert from "node:assert/strict";
import http from "node:http";
import handler from "../api/admin-verify.js";

const ADMIN_EMAIL = "jiastore65@gmail.com";
const ADMIN_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_ID = "22222222-2222-4222-8222-222222222222";

const users = {
  "admin-token": { id: ADMIN_ID, email: ADMIN_EMAIL },
  "other-token": { id: OTHER_ID, email: "someone.else@example.com" },
  "no-row-token": { id: ADMIN_ID, email: ADMIN_EMAIL },
};

const mock = http.createServer((req, res) => {
  res.setHeader("Content-Type", "application/json");
  const token = String(req.headers.authorization ?? "").replace(/^Bearer\s+/i, "");

  if (req.url?.startsWith("/auth/v1/user")) {
    const user = users[token];
    if (!user) {
      res.statusCode = 401;
      res.end(JSON.stringify({ message: "Invalid token" }));
      return;
    }
    res.end(JSON.stringify({ ...user, aud: "authenticated", role: "authenticated" }));
    return;
  }

  if (req.url?.startsWith("/rest/v1/admin_allowlist")) {
    if (token !== "admin-token" || !req.url.includes(`user_id=eq.${ADMIN_ID}`)) {
      res.end("[]");
      return;
    }
    res.end(JSON.stringify([{ user_id: ADMIN_ID, email: ADMIN_EMAIL, active: true }]));
    return;
  }

  res.statusCode = 404;
  res.end(JSON.stringify({ message: "Not found" }));
});

function request({ method = "POST", token = "", ip = "10.0.0.1", origin = "" } = {}) {
  const headers = { host: "localhost", "x-forwarded-for": ip };
  if (token) headers.authorization = `Bearer ${token}`;
  if (origin) headers.origin = origin;
  const req = { method, headers };
  const res = {
    code: 0,
    body: null,
    headers: {},
    setHeader(k, v) { this.headers[k] = String(v); },
    status(c) { this.code = c; return this; },
    json(b) { this.body = b; return this; },
  };
  return Promise.resolve(handler(req, res)).then(() => ({ status: res.code, body: res.body, headers: res.headers }));
}

await new Promise((resolve) => mock.listen(0, "127.0.0.1", resolve));
const address = mock.address();
process.env.SUPABASE_URL = `http://127.0.0.1:${address.port}`;
process.env.SUPABASE_ANON_KEY = "test-anon-key";

const results = [];
async function check(name, fn, expected) {
  const actual = await fn();
  assert.deepEqual({ status: actual.status, body: actual.body }, expected, name);
  results.push(`PASS  ${name}`);
}

try {
  await check("no token → 401", () => request({ ip: "10.0.0.2" }), {
    status: 401, body: { allowed: false, reason: "unauthenticated" },
  });

  await check("invalid token → 401", () => request({ token: "bad-token", ip: "10.0.0.3" }), {
    status: 401, body: { allowed: false, reason: "unauthenticated" },
  });

  await check("different email → 403", () => request({ token: "other-token", ip: "10.0.0.4" }), {
    status: 403, body: { allowed: false, reason: "forbidden" },
  });

  await check("authorized email without allowlist row → 403", () => request({ token: "no-row-token", ip: "10.0.0.5" }), {
    status: 403, body: { allowed: false, reason: "forbidden" },
  });

  await check("authorized email + allowlist row → 200", () => request({ token: "admin-token", ip: "10.0.0.6" }), {
    status: 200, body: { allowed: true, email: ADMIN_EMAIL },
  });

  await check("cross-origin request → 403", () => request({ token: "admin-token", ip: "10.0.0.7", origin: "https://evil.example" }), {
    status: 403, body: { allowed: false, reason: "origin" },
  });

  await check("GET → 405", () => request({ method: "GET", ip: "10.0.0.8" }), {
    status: 405, body: { allowed: false, reason: "method" },
  });

  const savedUrl = process.env.SUPABASE_URL;
  const savedKey = process.env.SUPABASE_ANON_KEY;
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_ANON_KEY;
  await check("missing server env → 503 (fail closed)", () => request({ token: "admin-token", ip: "10.0.0.9" }), {
    status: 503, body: { allowed: false, reason: "unavailable" },
  });
  process.env.SUPABASE_URL = savedUrl;
  process.env.SUPABASE_ANON_KEY = savedKey;

  for (let i = 0; i < 60; i += 1) {
    const out = await request({ ip: "10.9.9.9" });
    assert.equal(out.status, 401, `rate-limit warmup ${i + 1}`);
  }
  const limited = await request({ ip: "10.9.9.9" });
  assert.equal(limited.status, 429, "rate limiter should return 429 after threshold");
  assert.equal(limited.headers["Retry-After"], "60");
  results.push("PASS  rate limit → 429 after 60 requests");

  console.log(results.join("\n"));
  console.log(`\n${results.length} admin authorization checks passed.`);
} finally {
  mock.close();
}
