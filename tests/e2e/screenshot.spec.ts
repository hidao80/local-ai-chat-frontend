import { expect, test } from "@playwright/test";
import { toChat } from "./support/findings";

test.describe("Full-Page Screenshot Tests", () => {
  test("capture settings screen", async ({ page }, testInfo) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");

    await expect(page.locator("#provider")).toBeVisible();
    await page.screenshot({
      path: `screenshots/settings-${testInfo.project.name}.png`,
      fullPage: true,
    });
  });

  test("capture chat screen", async ({ page }, testInfo) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");

    // Switch from the settings view to the chat view
    await toChat(page);
    await expect(page.getByPlaceholder("Type a message...")).toBeVisible();

    await page.screenshot({
      path: `screenshots/chat-${testInfo.project.name}.png`,
      fullPage: true,
    });
  });
});
