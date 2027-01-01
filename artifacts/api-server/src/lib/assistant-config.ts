export type AssistantProviderCheckCode =
  | "ready"
  | "missing_configuration"
  | "provider_unavailable"
  | "rate_limited"
  | "empty_response";

export type AssistantProviderCheck = {
  configured: boolean;
  reachable: boolean;
  code: AssistantProviderCheckCode;
};

export function hasOpenAIIntegration(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(
    env.AI_INTEGRATIONS_OPENAI_API_KEY?.trim() &&
    env.AI_INTEGRATIONS_OPENAI_BASE_URL?.trim(),
  );
}

export function assistantProviderCheckResult(
  code: AssistantProviderCheckCode,
): AssistantProviderCheck {
  return {
    configured: code !== "missing_configuration",
    reachable: code === "ready",
    code,
  };
}
