import { expect, type Page, test } from "@playwright/test";
import { mockLmStudio, mockOllama, modelOptionLabels } from "./support/app";
import { startSending, toChat } from "./support/findings";

/** Select `provider` in Settings and wait for its model list. */
async function openProvider(page: Page, provider: string) {
  await page.goto("/");
  await page.locator("#provider").selectOption(provider);
  await expect(page.locator("#model option").first()).toBeAttached();
}

test.describe("Chat with the other providers", () => {
  test("Ollama: detects reasoning models and streams the reply", async ({
    page,
  }) => {
    const mock = await mockOllama(page, {
      models: [
        { name: "acme-deep", modelfile: "PARAMETER reasoning on" },
        { name: "acme-plain", modelfile: "FROM acme" },
      ],
      reply: "**hello** from Ollama",
    });
    await openProvider(page, "ollama");
    // Neither name suggests reasoning, so the mark comes from /api/show
    await expect
      .poll(() => modelOptionLabels(page))
      .toEqual(["acme-deep 🧠", "acme-plain"]);
    await expect(page.locator("#reasoningEffort")).toBeVisible();

    await toChat(page);
    await startSending(page, "hi");

    await expect(page.locator("strong", { hasText: "hello" })).toBeVisible();
    await expect(page.getByText("hello from Ollama")).toBeVisible();
    expect(mock.chatBodies).toEqual([
      {
        model: "acme-deep",
        messages: [{ role: "user", content: "hi" }],
        stream: true,
        think: "medium",
      },
    ]);
  });

  test("GPT4ALL: goes through the dev proxy without streaming", async ({
    page,
  }) => {
    const mock = await mockLmStudio(page, {
      endpoint: "/api/gpt4all",
      models: [{ key: "acme-local" }],
      reply: "**hello** from GPT4ALL",
    });
    await openProvider(page, "gpt4all");
    await toChat(page);
    await startSending(page, "hi");

    await expect(page.locator("strong", { hasText: "hello" })).toBeVisible();
    expect(mock.chatBodies).toEqual([
      { model: "acme-local", messages: [{ role: "user", content: "hi" }] },
    ]);
  });

  test("llama.cpp: streams from its own default endpoint", async ({ page }) => {
    const mock = await mockLmStudio(page, {
      endpoint: "http://localhost:8080",
      models: [{ key: "acme-local" }],
      stream: true,
      reply: "**hello** from llama.cpp",
    });
    await openProvider(page, "llamacpp");
    await toChat(page);
    await startSending(page, "hi");

    await expect(page.getByText("hello from llama.cpp")).toBeVisible();
    expect(mock.chatBodies).toHaveLength(1);
    expect(mock.chatBodies[0]).toMatchObject({
      model: "acme-local",
      stream: true,
    });
  });
});
