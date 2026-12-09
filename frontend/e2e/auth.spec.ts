import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { site, emailLink, login } from "./helpers/accounts";
test.use({ baseURL: site });

test("cookie-based account lifecycle, direct chat access, profile, session revocation and password recovery", async ({
  page,
  context,
  browser,
  request,
}) => {
  test.setTimeout(90000);
  const email = `e2e-${randomUUID()}@example.test`;
  const password = "StrongPassword123!";
  await page.goto("/settings");
  await expect(page).toHaveURL(/\/login$/);
  await page.getByRole("link", { name: "Create account", exact: true }).click();
  await page.getByLabel("Full name", { exact: true }).fill("Alex Test");
  await page.getByLabel("Email address", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password", { exact: true }).fill(password);
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await expect(page).toHaveURL(/\/app$/);
  const account = await context.request.get(`${site}/api/v1/me`, { headers: { Origin: site } });
  expect((await account.json()).data.email_verified_at).toBeNull();
  await expect(
    page.getByRole("heading", { name: "Messages", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Account settings", exact: true })
    .click();
  const picture = page.getByRole("form", { name: "Profile picture settings" });
  const fileInput = picture.getByLabel("Profile picture", { exact: true });
  await fileInput.setInputFiles({ name: "invalid.svg", mimeType: "image/svg+xml", buffer: Buffer.from("<svg/>") });
  await picture.getByRole("button", { name: "Upload picture" }).click();
  await expect(picture.getByRole("alert")).toBeVisible();
  await fileInput.setInputFiles({
    name: "avatar.png",
    mimeType: "image/png",
    buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aEnkAAAAASUVORK5CYII=", "base64"),
  });
  await picture.getByRole("button", { name: "Upload picture" }).click();
  await expect(picture.getByRole("status")).toHaveText("Profile picture updated.");
  const avatar = picture.locator("img");
  await expect.poll(() => avatar.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  const imagePath = (await avatar.getAttribute("src"))!;
  expect((await request.get(site + imagePath, { headers: { Origin: site } })).status()).toBe(401);
  await page.getByLabel("Full name", { exact: true }).fill("Alex Updated");
  await page
    .getByLabel("About you", { exact: true })
    .fill("A thoughtful profile.");
  await page.getByRole("button", { name: "Save profile", exact: true }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Profile updated." }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Full name", { exact: true })).toHaveValue(
    "Alex Updated",
  );
  await expect(avatar).toHaveAttribute("src", imagePath);
  await picture.getByRole("button", { name: "Remove picture" }).click();
  await expect(picture.getByRole("status")).toHaveText("Profile picture removed.");
  await expect(picture.getByRole("img", { name: "Profile initials" })).toBeVisible();

  const other = await browser.newContext({ baseURL: site });
  try {
    const otherPage = await other.newPage();
    await login(otherPage, email, password);
    const passwordSection = page.locator("section.card").filter({
      has: page.getByRole("heading", { name: "Password", exact: true }),
    });
    await passwordSection
      .getByLabel("Current password", { exact: true })
      .fill(password);
    await passwordSection
      .getByLabel("New password", { exact: true })
      .fill("ChangedPassword123!");
    await passwordSection
      .getByLabel("Confirm password", { exact: true })
      .fill("ChangedPassword123!");
    await passwordSection
      .getByRole("button", { name: "Update password", exact: true })
      .click();
    await expect(
      page.getByRole("status").filter({ hasText: "Password updated." }),
    ).toBeVisible();
    expect(
      (
        await other.request.get(`${site}/api/v1/me`, {
          headers: { Origin: site },
        })
      ).status(),
    ).toBe(401);
  } finally {
    await other.close();
  }
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Your account, your space." }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  await login(page, email, "ChangedPassword123!");
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.getByRole("link", { name: "Forgot your password?" }).click();
  await expect(page).toHaveURL(/\/forgot-password$/);
  await page.getByLabel("Email address", { exact: true }).fill(email);
  const recoveryResponse = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/v1/forgot-password") &&
      response.request().method() === "POST",
  );
  await page
    .getByRole("button", { name: "Send reset link", exact: true })
    .click();
  expect((await recoveryResponse).status()).toBe(202);
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "If an eligible account exists" }),
  ).toBeVisible();
  const reset = await emailLink(request, email, "/reset-password");
  await page.goto(reset);
  await page
    .getByLabel("New password", { exact: true })
    .fill("RecoveredPassword123!");
  await page
    .getByLabel("Confirm password", { exact: true })
    .fill("RecoveredPassword123!");
  await page
    .getByRole("button", { name: "Reset password", exact: true })
    .click();
  await expect(page).toHaveURL(/\/login\?password-reset=1$/);
  await login(page, email, "RecoveredPassword123!");
  await page.goto("/admin");
  await expect(page.getByRole("alert")).toContainText(
    "do not have administrator access",
  );
  const cookies = await context.cookies();
  expect(
    cookies.find(
      (cookie) =>
        cookie.name === (process.env.E2E_SESSION_COOKIE || "webrchat-session"),
    )?.httpOnly,
  ).toBe(true);
  expect(
    await page.evaluate(() =>
      Object.keys(localStorage).filter(
        (key) => !/^pusherTransport(TLS|NonTLS)$/.test(key),
      ),
    ),
  ).toEqual([]);
});

test("login rejects a cookie request without a CSRF token or same-origin fetch metadata", async ({
  request,
}) => {
  const response = await request.post(`${site}/api/v1/login`, {
    headers: { Origin: site, Accept: "application/json" },
    data: { email: "missing@example.test", password: "WrongPassword123!" },
  });
  expect(response.status()).toBe(419);
});
