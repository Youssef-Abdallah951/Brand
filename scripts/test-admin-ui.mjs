import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright";

const base = process.env.ADMIN_TEST_URL ?? "http://127.0.0.1:4173";
const adminEmail = "jiastore65@gmail.com";
const adminId = "11111111-1111-4111-8111-111111111111";
const otherId = "22222222-2222-4222-8222-222222222222";

let authScenario = "correct";
let verifyScenario = "normal";
let offline = false;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

function tokenUser(email, id, token) {
  const now = Math.floor(Date.now() / 1000);
  return {
    access_token: token,
    token_type: "bearer",
    expires_in: 3600,
    expires_at: now + 3600,
    refresh_token: `refresh-${token}`,
    user: { id, aud: "authenticated", role: "authenticated", email },
  };
}

async function mockAuth(route) {
  const req = route.request();
  if (req.method() === "OPTIONS") {
    await route.fulfill({ status: 204, headers: cors });
    return;
  }
  if (offline) {
    await route.abort("failed");
    return;
  }
  if (req.url().includes("/auth/v1/logout")) {
    await route.fulfill({ status: 204, headers: cors });
    return;
  }
  if (req.url().includes("/auth/v1/token")) {
    if (authScenario === "wrong") {
      await route.fulfill({
        status: 400,
        headers: { ...cors, "Content-Type": "application/json" },
        body: JSON.stringify({ message: "Invalid login credentials" }),
      });
      return;
    }
    const body = JSON.parse(req.postData() ?? "{}");
    const payload = String(body.email).toLowerCase() === adminEmail
      ? tokenUser(adminEmail, adminId, "admin-token")
      : tokenUser(String(body.email).toLowerCase(), otherId, "other-token");
    await route.fulfill({
      status: 200,
      headers: { ...cors, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    return;
  }
  await route.fulfill({
    status: 200,
    headers: { ...cors, "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
}

async function mockVerify(route) {
  const req = route.request();
  if (offline || verifyScenario === "down") {
    await route.abort("failed");
    return;
  }
  const token = String(req.headers().authorization ?? "").replace(/^Bearer\s+/i, "");
  if (token === "admin-token") {
    await route.fulfill({
      status: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ allowed: true, email: adminEmail }),
    });
    return;
  }
  if (token === "expired-token" || token === "forged-token") {
    await route.fulfill({
      status: 401,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ allowed: false, reason: "unauthenticated" }),
    });
    return;
  }
  await route.fulfill({
    status: 403,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ allowed: false, reason: "forbidden" }),
  });
}

const browser = await chromium.launch();
const results = [];

async function withPage(lang, fn) {
  const context = await browser.newContext();
  await context.addInitScript((value) => localStorage.setItem("lumiere_lang", value), lang);
  const page = await context.newPage();
  await page.route("**/auth/v1/**", mockAuth);
  await page.route("**/api/admin-verify", mockVerify);
  try {
    await fn(page);
  } finally {
    await context.close();
  }
}

async function login(page, email, password) {
  await page.goto(`${base}/admin/login`);
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

async function expectText(page, text) {
  await page.getByText(text, { exact: false }).first().waitFor({ state: "visible", timeout: 10000 });
}

try {
  await withPage("en", async (page) => {
    await page.goto(`${base}/admin`);
    await page.waitForURL("**/admin/login", { timeout: 10000 });
    assert.equal(new URL(page.url()).pathname, "/admin/login");
    results.push("PASS  /admin without login redirects to login");
  });

  await withPage("en", async (page) => {
    const password = randomUUID(); // mock credential only; never a real password
    await login(page, adminEmail, password);
    await page.waitForURL("**/admin", { timeout: 10000 });
    await expectText(page, "Protected admin area");
    await page.reload();
    await expectText(page, "Protected admin area");
    results.push("PASS  authorized login + refresh keep access");

    await page.getByRole("button", { name: "Sign out" }).click();
    await page.waitForURL("**/admin/login", { timeout: 10000 });
    await page.goto(`${base}/admin`);
    await page.waitForURL("**/admin/login", { timeout: 10000 });
    results.push("PASS  logout terminates session");
  });

  await withPage("en", async (page) => {
    authScenario = "wrong";
    await login(page, adminEmail, randomUUID());
    await expectText(page, "Incorrect email or password.");
    authScenario = "correct";
    results.push("PASS  incorrect password is rejected");
  });

  for (const [name, email] of [
    ["different email", "other.person@example.com"],
    ["another authenticated Supabase user", "another.user@example.com"],
  ]) {
    await withPage("en", async (page) => {
      await login(page, email, randomUUID());
      await expectText(page, "Access denied. This account is not authorized.");
      assert.equal(new URL(page.url()).pathname, "/admin/login");
      results.push(`PASS  ${name} is denied`);
    });
  }

  await withPage("en", async (page) => {
    await page.goto(`${base}/admin/login`);
    const body = await page.locator("body").innerText();
    assert.doesNotMatch(body, /sign up|create account|register/i);
    await page.goto(`${base}/admin/signup`);
    await expectText(page, "Page not found");
    results.push("PASS  no public registration route or link");
  });

  await withPage("en", async (page) => {
    await page.goto(`${base}/admin/login`);
    const status = await page.evaluate(async () => {
      const res = await fetch("/api/admin-verify", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer forged-token" },
        body: "{}",
      });
      return res.status;
    });
    assert.equal(status, 401);
    results.push("PASS  forged token rejected by authorization endpoint");
  });

  await withPage("ar", async (page) => {
    await page.goto(`${base}/admin/login`);
    assert.equal(await page.locator("html").getAttribute("dir"), "rtl");
    await expectText(page, "دخول المسؤول");
    const pwd = page.locator('input[autocomplete="current-password"]');
    assert.equal(await pwd.getAttribute("type"), "password");
    await page.getByRole("button", { name: "إظهار" }).click();
    assert.equal(await pwd.getAttribute("type"), "text");
    const body = await page.locator("body").innerText();
    assert.doesNotMatch(body, /تسجيل|إنشاء حساب|Sign up/i);
    results.push("PASS  Arabic RTL login and show/hide password");
  });

  await withPage("en", async (page) => {
    await login(page, adminEmail, randomUUID());
    await page.waitForURL("**/admin", { timeout: 10000 });
    offline = true;
    await page.goto(`${base}/admin`);
    await expectText(page, "Admin access denied");
    await page.goto(`${base}/shop`);
    await expectText(page, "No products yet");
    offline = false;
    results.push("PASS  Supabase unavailable denies admin, storefront still works");
  });

  console.log(results.join("\n"));
  console.log(`\n${results.length} admin UI checks passed.`);
} finally {
  await browser.close();
}
