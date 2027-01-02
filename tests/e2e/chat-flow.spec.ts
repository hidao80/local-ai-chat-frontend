import { expect, test } from "@playwright/test";
import {
  armIdbGate,
  backToSettings,
  deferred,
  deleteSession,
  hangIdbOpens,
  installIdbGate,
  LM_STUDIO,
  mockLmStudio,
  openLmStudioSettings,
  releaseIdbGate,
  sendChatMessage,
  sessionItem,
  storedSessionTitles,
  waitForIdbGate,
} from "./support/app";
import {
  afterRender,
  askFirstQuestion,
  deleteThenFinishReply,
  FIRST,
  REPLY,
  reopenAfterReload,
  replyHandled,
  toChat,
  waitForSavedMessages,
} from "./support/findings";

const MODELS = [{ key: "google/gemma-3-12b" }];

test.describe("Chat flow", () => {
  test("requests streaming and renders the streamed reply", async ({
    page,
  }) => {
    const mock = await mockLmStudio(page, {
      models: MODELS,
      stream: true,
      reply: "Hello **streamed** world",
    });
    await openLmStudioSettings(page);

    await sendChatMessage(page, "hi");

    await expect(page.locator("strong", { hasText: "streamed" })).toBeVisible();
    await expect(page.getByText("Hello streamed world")).toBeVisible();
    expect(mock.chatBodies[0]).toMatchObject({
      stream: true,
      stream_options: { include_usage: true },
    });
  });

  test("keeps a pending reply in the session it was asked in (B1)", async ({
    page,
  }) => {
    let release = () => {};
    const hold = new Promise<void>((resolve) => {
      release = resolve;
    });
    await mockLmStudio(page, {
      models: MODELS,
      stream: true,
      reply: "answer for first",
      hold,
    });
    await openLmStudioSettings(page);
    await page.getByRole("button", { name: "To Chat →" }).click();

    const input = page.getByPlaceholder("Type a message...");
    const replied = page.waitForResponse(`${LM_STUDIO}/v1/chat/completions`);
    await input.fill("first question");
    await input.press("Enter");
    // Switch to a new chat while the reply is still pending
    await page.getByRole("button", { name: "+ New Chat" }).click();
    await expect(page.getByText("No messages yet")).toBeVisible();

    release();
    await replied;
    await replyHandled(page);

    // The new chat stays empty
    await expect(page.getByText("answer for first")).toHaveCount(0);
    await expect(page.getByText("No messages yet")).toBeVisible();

    // The reply was saved to the original session
    await page.getByRole("button", { name: /first question/ }).click();
    await expect(page.getByText("answer for first")).toBeVisible();
  });

  for (const [browser, init] of [
    ["most browsers", { isComposing: true }],
    ["Safari", { keyCode: 229 }],
  ] as const) {
    test(`does not send on the Enter that confirms IME input in ${browser} (B3)`, async ({
      page,
    }) => {
      const mock = await mockLmStudio(page, { models: MODELS });
      await openLmStudioSettings(page);
      await page.getByRole("button", { name: "To Chat →" }).click();
      const input = page.getByPlaceholder("Type a message...");
      await input.fill("にほんご");

      await input.dispatchEvent("keydown", {
        key: "Enter",
        code: "Enter",
        ...init,
        bubbles: true,
      });
      await afterRender(page);
      expect(mock.chatBodies).toHaveLength(0);
      await expect(input).toHaveValue("にほんご");

      const replied = page.waitForResponse(`${LM_STUDIO}/v1/chat/completions`);
      await input.press("Enter");
      await replied;
      expect(mock.chatBodies).toHaveLength(1);
    });
  }

  test("updates the history list without reloading all sessions", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const counter = window as unknown as { __getAllCalls: number };
      counter.__getAllCalls = 0;
      const original = IDBObjectStore.prototype.getAll;
      IDBObjectStore.prototype.getAll = function (...args) {
        counter.__getAllCalls++;
        return original.apply(this, args);
      };
    });
    await mockLmStudio(page, { models: MODELS });
    await openLmStudioSettings(page);
    const getAllCalls = () =>
      page.evaluate(
        () => (window as unknown as { __getAllCalls: number }).__getAllCalls,
      );
    await page.getByRole("button", { name: "To Chat →" }).click();
    await expect(page.getByText("No messages yet")).toBeVisible();
    // Initial load (React StrictMode runs it twice in development)
    const afterInitialLoad = await getAllCalls();

    await sendChatMessage(page, "one");
    await sendChatMessage(page, "two");

    await expect(page.getByRole("button", { name: /^one / })).toBeVisible();
    // Saving updates the list in place instead of reading every session again
    expect(await getAllCalls()).toBe(afterInitialLoad);
  });

  test("keeps a pending reply across a Settings round trip (F2)", async ({
    page,
  }) => {
    const first = deferred();
    const { replied } = await askFirstQuestion(page, [first]);

    await backToSettings(page);
    await toChat(page);
    // Still the same session, still waiting: no second request can start
    await expect(page.getByText("first question").last()).toBeVisible();
    await expect(page.getByPlaceholder("Type a message...")).toBeDisabled();

    first.release();
    await replied;
    await expect(page.getByText(REPLY)).toBeVisible();
    await waitForSavedMessages(page, FIRST, 2);
    await reopenAfterReload(page, FIRST);
    await expect(page.getByText(REPLY)).toHaveCount(1);
  });

  test("lists the same sessions as storage after a Settings round trip (F5)", async ({
    page,
  }) => {
    const first = deferred();
    const { replied } = await askFirstQuestion(page, [first]);

    await backToSettings(page);
    await toChat(page);
    await deleteThenFinishReply(page, first, replied);

    await expect(sessionItem(page, FIRST)).toHaveCount(
      (await storedSessionTitles(page)).filter((t) => FIRST.test(t)).length,
    );
  });

  test("keeps a session deleted while its reply is pending deleted (F1)", async ({
    page,
  }) => {
    const first = deferred();
    const { replied } = await askFirstQuestion(page, [first]);

    await deleteThenFinishReply(page, first, replied);

    await expect(sessionItem(page, FIRST)).toHaveCount(0);
    expect(await storedSessionTitles(page)).toEqual([]);
  });

  test("ignores a second delete of a session that is still being deleted (F6)", async ({
    page,
  }) => {
    await installIdbGate(page);
    await page.clock.install();
    const first = deferred();
    const { replied } = await askFirstQuestion(page, [first]);
    await waitForSavedMessages(page, FIRST, 1);

    // Hold the first delete's completion; the row stays listed meanwhile
    const removal = await armIdbGate(page, "chat-history", "readwrite");
    await deleteSession(page, FIRST);
    await waitForIdbGate(page, removal);
    await deleteSession(page, FIRST);
    // A second delete, if issued, runs after the first one and times out
    await hangIdbOpens(page, "chat-history");
    await releaseIdbGate(page, removal);
    await expect(sessionItem(page, FIRST)).toHaveCount(0);
    await page.clock.fastForward(6_000); // past runInStore's 5 s timeout
    await hangIdbOpens(page, null);

    first.release();
    await replied;
    await replyHandled(page);
    expect(await storedSessionTitles(page)).toEqual([]);
  });

  test("keeps a reply that finishes while its session loads (F3)", async ({
    page,
  }) => {
    await installIdbGate(page);
    const first = deferred();
    const { replied: firstReplied } = await askFirstQuestion(page, [first]);
    await page.getByRole("button", { name: "+ New Chat" }).click();

    // Open the pending session; hold the load's completion
    const load = await armIdbGate(page, "chat-history", "readonly");
    await sessionItem(page, FIRST).click();
    await waitForIdbGate(page, load);
    // The reply finishes while the load is still in flight
    first.release();
    await firstReplied;
    await replyHandled(page);
    // Still the empty new chat, so the load really is being held
    await expect(page.getByText("No messages yet")).toBeVisible();
    await releaseIdbGate(page, load);
    await expect(page.getByText("No messages yet")).toHaveCount(0);

    await sendChatMessage(page, "second question");
    await waitForSavedMessages(page, FIRST, 4);
    await reopenAfterReload(page, FIRST);
    await expect(page.getByText("second question")).toBeVisible();
    await expect(page.getByText(REPLY)).toHaveCount(2);
  });

  test("stays on a new chat when an earlier delete completes late (F4)", async ({
    page,
  }) => {
    await installIdbGate(page);
    await mockLmStudio(page, { models: MODELS, reply: REPLY });
    await openLmStudioSettings(page);
    await sendChatMessage(page, "first question");
    await expect(page.getByText(REPLY)).toBeVisible();
    await waitForSavedMessages(page, FIRST, 2);

    // Delete the current session; hold the delete's completion
    const removal = await armIdbGate(page, "chat-history", "readwrite");
    await deleteSession(page, FIRST);
    await waitForIdbGate(page, removal);
    await page.getByRole("button", { name: "+ New Chat" }).click();
    await sendChatMessage(page, "next question");
    await expect(page.getByText(REPLY)).toBeVisible();
    // Still listed, so the delete really is being held
    await expect(sessionItem(page, FIRST)).toBeVisible();

    await releaseIdbGate(page, removal);
    await expect(sessionItem(page, FIRST)).toHaveCount(0);
    await expect(page.getByText("No messages yet")).toHaveCount(0);
    await expect(page.getByText(REPLY)).toBeVisible();
  });
});
