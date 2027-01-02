import { expect, test } from "@playwright/test";
import { mockLmStudio, openLmStudioSettings } from "./support/app";
import { startSending, toChat } from "./support/findings";
import { streamChatReplies } from "./support/streamServer";

test.describe("Streamed replies", () => {
  let stream: Awaited<ReturnType<typeof streamChatReplies>>;

  test.beforeEach(async ({ page }) => {
    await mockLmStudio(page, { models: [{ key: "google/gemma-3-12b" }] });
    stream = await streamChatReplies(page);
    await openLmStudioSettings(page);
    await toChat(page);
    await startSending(page, "hi");
  });

  test.afterEach(() => stream.close());

  test("shows the text as it arrives", async ({ page }) => {
    await stream.send("first part");
    // Nothing else has been sent yet, so this is the partial reply
    await expect(page.getByText("first part", { exact: true })).toBeVisible();

    await stream.send(", second part");
    await stream.finish();
    await expect(
      page.getByText("first part, second part", { exact: true }),
    ).toBeVisible();
    await expect(page.getByPlaceholder("Type a message...")).toBeEnabled();
  });

  test("reports a connection lost in the middle of a reply", async ({
    page,
  }) => {
    await stream.send("first part");
    await expect(page.getByText("first part", { exact: true })).toBeVisible();

    await stream.disconnect();
    await expect(page.getByText(/^Error: ./)).toBeVisible();
    // The user can ask again
    await expect(page.getByPlaceholder("Type a message...")).toBeEnabled();
  });
});
