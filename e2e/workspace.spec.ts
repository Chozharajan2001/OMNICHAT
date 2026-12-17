import { expect, test } from "@playwright/test";

test("opens the workspace with a composer and the transcript search", async ({ page }) => {
    await page.goto("/chat");

    await expect(page.locator("#chat-composer")).toBeVisible();
    await expect(
        page.getByRole("button", { name: "Search this conversation" })
    ).toBeVisible();
});

test("opens the transcript search and shows its two lists", async ({ page }) => {
    await page.goto("/chat");
    await page.getByRole("button", { name: "Search this conversation" }).click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(page.getByLabel("Find in this conversation")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Bookmarks" })).toBeVisible();
});

test("runs a command from the command palette", async ({ page }) => {
    await page.goto("/chat");

    await page.keyboard.press("Control+k");
    const search = page.getByLabel("Search commands");
    await expect(search).toBeVisible();

    await search.fill("General settings");
    await page.keyboard.press("Enter");

    await expect(page).toHaveURL(/\/settings\/general/);
});

test("closes the command palette with Escape without running anything", async ({ page }) => {
    await page.goto("/chat");

    await page.keyboard.press("Control+k");
    await expect(page.getByLabel("Search commands")).toBeVisible();
    await page.keyboard.press("Escape");

    await expect(page.getByLabel("Search commands")).toBeHidden();
    await expect(page).toHaveURL(/\/chat/);
});

test("shows the seven settings sections and their sub-screens", async ({ page }) => {
    await page.goto("/settings/general");

    const nav = page.getByRole("navigation");
    for (const label of [
        "General",
        "Interface",
        "Models",
        "Chats",
        "Personalization",
        "Account",
        "About",
    ]) {
        await expect(nav.getByRole("link", { name: label })).toBeVisible();
    }
    await expect(nav.getByRole("link", { name: "Privacy and data" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Projects" })).toBeVisible();
});

test("keeps the old settings addresses working", async ({ page }) => {
    await page.goto("/settings/preferences");
    await expect(page).toHaveURL(/\/settings\/general/);

    await page.goto("/settings/providers");
    await expect(page).toHaveURL(/\/settings\/models/);
});

test("lets the signed-in account read its own conversations", async ({ page }) => {
    const response = await page.request.get("/api/conversations");

    expect(response.status()).toBe(200);
});
