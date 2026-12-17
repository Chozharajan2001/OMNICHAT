import { expect, test } from "@playwright/test";
import { E2E_EMAIL } from "./support/account";

// This file is about what happens without a session, so it starts
// without the saved one.
test.use({ storageState: { cookies: [], origins: [] } });

test("sends an anonymous visitor to the sign-in screen", async ({ page }) => {
    await page.goto("/chat");

    await expect(page).toHaveURL(/\/login/);
    // The card title is not a heading element, so it is matched by text.
    await expect(page.getByText("Sign in to OmniChat")).toBeVisible();
});

test("refuses a wrong password without giving anything away", async ({ page }) => {
    await page.goto("/login");
    // The seeded account with a wrong password: an account that does not
    // exist at all is a different case (a desktop setup may create one on
    // the spot), and this test is about the password being wrong.
    await page.getByLabel("Email").fill(E2E_EMAIL);
    await page.getByLabel("Password").fill("WrongPassw0rd!");
    await page.getByRole("button", { name: "Sign In" }).click();

    // Next.js keeps its own empty role=alert for route announcements, so
    // the form's message is picked out by what it says.
    const alert = page.getByRole("alert").filter({ hasText: "Unable to sign in" });
    await expect(alert).toBeVisible();
    // The message must not echo the address that was tried.
    await expect(alert).not.toContainText(E2E_EMAIL);
});

test("answers an anonymous API call with 401", async ({ page }) => {
    const response = await page.request.get("/api/conversations");

    expect(response.status()).toBe(401);
});

test("keeps the metrics endpoint closed without a token", async ({ page }) => {
    const response = await page.request.get("/api/metrics");

    // The endpoint does not even announce itself: 404, not 401.
    expect(response.status()).toBe(404);
});
