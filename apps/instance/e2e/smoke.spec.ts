import { expect, test } from "@playwright/test";

test("login page renders with an email form", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.getByLabel("Work email")).toBeVisible();
  await expect(page.getByRole("button", { name: "Email me a sign-in link" })).toBeVisible();
});

test("signed-out visitors are sent to login", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
});

test("deep links keep their destination through login", async ({ page }) => {
  await page.goto("/api/qbo/connect");
  await expect(page).toHaveURL(/\/login\?next=%2Fapi%2Fqbo%2Fconnect$/);
});

test("the QBO webhook rejects an unsigned request", async ({ request }) => {
  const res = await request.post("/api/qbo/webhook", { data: { eventNotifications: [] } });
  expect(res.status()).toBe(401);
});

test("security headers are set", async ({ request }) => {
  const res = await request.get("/login");
  expect(res.headers()["x-frame-options"]).toBe("DENY");
  expect(res.headers()["x-content-type-options"]).toBe("nosniff");
  expect(res.headers()["x-powered-by"]).toBeUndefined();
});
