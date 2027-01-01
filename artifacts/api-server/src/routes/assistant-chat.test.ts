import assert from "node:assert/strict";
import { once } from "node:events";
import express, { type RequestHandler } from "express";
import test from "node:test";

import {
  buildAssistantResponseRequest,
  createAssistantChatHandler,
  createAssistantProviderCheckHandler,
  type AssistantResponseCreator,
  type AssistantResponseResult,
} from "./assistant-chat";

async function withRoutes(
  routes: { chat?: RequestHandler; verify?: RequestHandler },
  run: (baseUrl: string) => Promise<void>,
) {
  const app = express();
  app.use(express.json());
  if (routes.chat) app.post("/api/assistant/chat", routes.chat);
  if (routes.verify) app.post("/api/assistant/verify", routes.verify);

  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Test server did not bind a TCP port.");

  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
}

test("Responses request builder maps conversation and tools without reasoning_effort", () => {
  const request = buildAssistantResponseRequest({
    messages: [
      { role: "user", content: "افتح الإعدادات" },
      {
        role: "assistant",
        content: "",
        toolCalls: [{ id: "call-1", name: "open_app", arguments: "{\"app\":\"Settings\"}" }],
      },
      { role: "tool", content: "تم فتح الإعدادات.", toolCallId: "call-1" },
    ],
    screenControlsAvailable: true,
  });

  assert.equal(request.model, "gpt-6.1-sol");
  assert.equal(request.store, false);
  assert.equal(Object.hasOwn(request, "reasoning_effort"), false);
  assert.equal(request.parallel_tool_calls, false);
  assert.ok(Array.isArray(request.input));
  const input = request.input as Exclude<typeof request.input, string | null | undefined>;
  assert.deepEqual(input.map((item) => item.type ?? ("role" in item ? item.role : "unknown")), [
    "user",
    "function_call",
    "function_call_output",
  ]);
  const functionTool = request.tools?.find((item) => item.type === "function");
  assert.ok(functionTool && functionTool.type === "function");
  assert.equal(functionTool.strict, false);
});

test("POST /api/assistant/chat returns Responses API tool calls in the app contract", async () => {
  let capturedRequest: Parameters<AssistantResponseCreator>[0] | undefined;
  const result = {
    output_text: "",
    output: [{
      type: "function_call",
      call_id: "call-mock-1",
      name: "open_app",
      arguments: "{\"app\":\"Settings\"}",
    }],
  } as unknown as AssistantResponseResult;

  const createResponse: AssistantResponseCreator = async (request) => {
    capturedRequest = request;
    return result;
  };

  await withRoutes(
    { chat: createAssistantChatHandler(createResponse, () => true) },
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/assistant/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          messages: [{ role: "user", content: "افتح الإعدادات" }],
          screenControlsAvailable: false,
        }),
      });
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), {
        content: "",
        toolCalls: [{
          id: "call-mock-1",
          name: "open_app",
          arguments: "{\"app\":\"Settings\"}",
        }],
      });
    },
  );

  assert.ok(capturedRequest);
  assert.equal(Object.hasOwn(capturedRequest, "reasoning_effort"), false);
});

test("POST /api/assistant/verify returns only safe provider state", async () => {
  let capturedRequest: Parameters<AssistantResponseCreator>[0] | undefined;
  const createResponse: AssistantResponseCreator = async (request) => {
    capturedRequest = request;
    return { output_text: "متصل", output: [] } as unknown as AssistantResponseResult;
  };

  await withRoutes(
    { verify: createAssistantProviderCheckHandler(createResponse, () => true) },
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/assistant/verify`, { method: "POST" });
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), {
        configured: true,
        reachable: true,
        code: "ready",
      });
    },
  );

  assert.ok(capturedRequest);
  assert.equal(Object.hasOwn(capturedRequest, "reasoning_effort"), false);
  assert.equal(capturedRequest.tool_choice, "none");
});

test("chat endpoint returns a safe 502 message for a rejected provider request", async () => {
  const createResponse: AssistantResponseCreator = async () => {
    throw Object.assign(new Error("private provider details"), {
      status: 400,
      code: "unsupported_value",
      param: "reasoning_effort",
    });
  };

  await withRoutes(
    { chat: createAssistantChatHandler(createResponse, () => true) },
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/assistant/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          messages: [{ role: "user", content: "اختبار" }],
          screenControlsAvailable: false,
        }),
      });
      assert.equal(response.status, 502);
      const body = await response.text();
      assert.match(body, /صيغة طلب الدردشة/);
      assert.doesNotMatch(body, /private provider details|reasoning_effort/);
    },
  );
});
