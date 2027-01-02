import { createServer, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import type { Page } from "@playwright/test";
import { CORS_HEADERS, LM_STUDIO } from "./app";

/**
 * Answer chat requests from a local server whose SSE reply the test sends piece
 * by piece (`route.fulfill` can only deliver a whole body at once).
 * Call after `mockLmStudio`, which keeps answering everything else.
 */
export async function streamChatReplies(page: Page) {
  let onRequest: (res: ServerResponse) => void = () => {};
  const reply = new Promise<ServerResponse>((resolve) => {
    onRequest = resolve;
  });
  const server = createServer((_, res) => {
    res.writeHead(200, {
      ...CORS_HEADERS,
      "Content-Type": "text/event-stream",
    });
    res.flushHeaders();
    onRequest(res);
  });
  await new Promise<void>((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve()),
  );
  const { port } = server.address() as AddressInfo;
  await page.route(`${LM_STUDIO}/v1/chat/completions`, (route) =>
    route.request().method() === "POST"
      ? route.continue({ url: `http://127.0.0.1:${port}/` })
      : route.fallback(),
  );

  return {
    /** Send one text delta. */
    send: async (content: string) => {
      const event = JSON.stringify({ choices: [{ delta: { content } }] });
      (await reply).write(`data: ${event}\n\n`);
    },
    /** End the reply normally. */
    finish: async () => {
      (await reply).end("data: [DONE]\n\n");
    },
    /** Drop the connection in the middle of the reply. */
    disconnect: async () => {
      (await reply).destroy();
    },
    close: () => {
      server.close();
      server.closeAllConnections();
    },
  };
}
