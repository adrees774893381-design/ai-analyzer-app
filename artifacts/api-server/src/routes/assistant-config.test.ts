import assert from "node:assert/strict";
import test from "node:test";

import {
  assistantProviderCheckResult,
  hasOpenAIIntegration,
} from "../lib/assistant-config";

test("OpenAI integration requires both server-side settings", () => {
  assert.equal(hasOpenAIIntegration({}), false);
  assert.equal(
    hasOpenAIIntegration({ AI_INTEGRATIONS_OPENAI_API_KEY: "test-only" }),
    false,
  );
  assert.equal(
    hasOpenAIIntegration({
      AI_INTEGRATIONS_OPENAI_API_KEY: "test-only",
      AI_INTEGRATIONS_OPENAI_BASE_URL: "https://example.invalid",
    }),
    true,
  );
  assert.equal(
    hasOpenAIIntegration({
      AI_INTEGRATIONS_OPENAI_API_KEY: " ",
      AI_INTEGRATIONS_OPENAI_BASE_URL: "https://example.invalid",
    }),
    false,
  );
});

test("provider check response contains only safe state, never configuration values", () => {
  const response = assistantProviderCheckResult("ready");
  assert.deepEqual(response, {
    configured: true,
    reachable: true,
    code: "ready",
  });
  assert.equal(JSON.stringify(response).includes("test-only"), false);
  assert.deepEqual(assistantProviderCheckResult("missing_configuration"), {
    configured: false,
    reachable: false,
    code: "missing_configuration",
  });
  assert.deepEqual(assistantProviderCheckResult("rate_limited"), {
    configured: true,
    reachable: false,
    code: "rate_limited",
  });
});
