import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { login, registerAccount, site } from "./helpers/accounts";

test.use({ baseURL: site });

test("verified administrator reviews a member report and revokes the member session", async ({ browser }) => {
  const email = process.env.E2E_ADMIN_EMAIL;
  const password = process.env.E2E_ADMIN_PASSWORD;
  test.skip(!email || !password, "Requires a disposable verified administrator on the local stack.");
  const admin = await browser.newPage({ baseURL: site });
  const member = await browser.newPage({ baseURL: site });
  try {
    await login(admin, email!, password!);
    await admin.goto("/admin");
    await expect(admin.getByRole("heading", { name: "Administration" })).toBeVisible();
    await expect(admin.getByRole("heading", { name: "Platform overview" })).toBeVisible();
    const adminId = await admin.evaluate(async () => (await (await fetch("/api/v1/me")).json()).data.id);
    const marker = randomUUID();
    const memberName = "Moderation QA " + marker.slice(0, 8);
    await registerAccount(member, memberName, marker + "@example.test");
    const reportId = await member.evaluate(async ({ adminId, marker }) => {
      await fetch("/sanctum/csrf-cookie");
      const token = document.cookie.split("; ").find((cookie) => cookie.startsWith("XSRF-TOKEN="))?.slice(11);
      const response = await fetch("/api/v1/reports", {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json", "X-XSRF-TOKEN": decodeURIComponent(token ?? "") },
        body: JSON.stringify({ reported_user_id: adminId, reason: "Synthetic QA report " + marker }),
      });
      if (!response.ok) throw new Error("Report request failed with " + response.status);
      return (await response.json()).data.id;
    }, { adminId, marker });
    await admin.reload();
    await admin.getByRole("button", { name: "Review report #" + reportId, exact: true }).click();
    await expect(admin.getByText("Reported reason: Synthetic QA report " + marker)).toBeVisible();
    await admin.getByRole("combobox", { name: "Decision" }).selectOption("dismissed");
    await admin.getByLabel("Moderator reason").fill("Synthetic QA review");
    await admin.getByRole("button", { name: "Save decision" }).click();
    await expect(admin.getByRole("status").filter({ hasText: "Change saved." })).toBeVisible();
    await admin.getByRole("button", { name: "members", exact: true }).click();
    await admin.getByLabel("Member name").fill(memberName);
    await admin.getByRole("button", { name: "Search", exact: true }).click();
    await admin.getByRole("button", { name: "Manage " + memberName }).click();
    await admin.getByLabel("Moderator reason").fill("Synthetic QA session revocation");
    await admin.getByRole("button", { name: "Suspend account" }).click();
    await expect(admin.getByText(memberName + " / Suspended", { exact: true })).toBeVisible();
    await member.reload();
    await expect(member).toHaveURL(/\/login$/);
    await admin.getByRole("button", { name: "audit", exact: true }).click();
    await expect(admin.getByText("moderation.account_suspended", { exact: true }).first()).toBeVisible();
  } finally {
    await Promise.all([admin.close(), member.close()]);
  }
});
