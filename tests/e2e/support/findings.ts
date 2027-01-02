import { expect, type Page, type Response } from "@playwright/test";
import {
  armIdbGateOnNextLoad,
  backToSettings,
  type deferred,
  deleteSession,
  LM_STUDIO,
  mockLmStudio,
  openLmStudioSettings,
  sessionItem,
  storedSessions,
  waitForIdbGate,
} from "./app";

/** Helpers shared by the regression tests of the Quint findings (chat-flow, api-key, security-settings). */

const MODELS = [{ key: "google/gemma-3-12b" }];
const CHAT_URL = `${LM_STUDIO}/v1/chat/completions`;
export const REPLY = "late answer";
export const FIRST = /first question/;

/** Go to the chat view. */
export async function toChat(page: Page) {
  await page.getByRole("button", { name: "To Chat →" }).click();
}

/** Type `text` and send it without waiting for the reply. */
export async function startSending(page: Page, text: string) {
  const input = page.getByPlaceholder("Type a message...");
  await input.fill(text);
  await input.press("Enter");
}

/**
 * Wait until the app has handled the pending reply: it has issued its save (if
 * any) and the message box is usable again.
 */
export async function replyHandled(page: Page) {
  await expect(page.getByPlaceholder("Type a message...")).toBeEnabled();
}

/** Wait until the stored session titled `title` has `count` messages. */
export async function waitForSavedMessages(
  page: Page,
  title: RegExp,
  count: number,
) {
  await expect
    .poll(
      async () =>
        (await storedSessions(page)).find((s) => title.test(s.title))?.messages
          .length,
    )
    .toBe(count);
}

/** Wait until React has rendered what happened so far and the browser has painted it. */
export async function afterRender(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
}

/**
 * Mock LM Studio with one hold per chat request, go to the chat view and send
 * "first question". Returns the (still pending) wait for its reply's response.
 */
export async function askFirstQuestion(
  page: Page,
  holds: ReturnType<typeof deferred>[],
) {
  await mockLmStudio(page, {
    models: MODELS,
    reply: REPLY,
    holds: holds.map((h) => h.promise),
  });
  await openLmStudioSettings(page);
  await toChat(page);
  const replied = page.waitForResponse(CHAT_URL);
  await startSending(page, "first question");
  await expect(sessionItem(page, FIRST)).toBeVisible();
  // Wrapped, so awaiting this helper does not wait for the held reply
  return { replied };
}

/** Delete the "first question" session, then let its pending reply finish. */
export async function deleteThenFinishReply(
  page: Page,
  reply: ReturnType<typeof deferred>,
  replied: Promise<Response>,
) {
  await deleteSession(page, FIRST);
  await expect(sessionItem(page, FIRST)).toHaveCount(0);
  reply.release();
  await replied;
  await replyHandled(page);
}

/** Reload, go to the chat view and open the session titled `title`. */
export async function reopenAfterReload(page: Page, title: RegExp) {
  await page.reload();
  await toChat(page);
  await sessionItem(page, title).click();
}

/** Save an LM Studio config with `apiKey` (by leaving Settings) and come back to Settings. */
export async function storeLmStudioKey(page: Page, apiKey: string) {
  await mockLmStudio(page, { models: MODELS });
  await openLmStudioSettings(page);
  await page.locator("#apikey").fill(apiKey);
  await toChat(page);
  await backToSettings(page);
}

/** Reload with the startup config load held (gate id 0). Needs `installIdbGate`. */
export async function reloadWithConfigLoadHeld(page: Page) {
  await armIdbGateOnNextLoad(page, "ai-chat-config", "readonly");
  await page.reload();
  await waitForIdbGate(page, 0);
}
