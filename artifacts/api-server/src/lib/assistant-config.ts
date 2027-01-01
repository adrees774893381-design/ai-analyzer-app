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

export type SafeProviderErrorMetadata = {
  providerStatus?: number;
  providerCode?: string;
  providerParam?: string;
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

export function safeProviderErrorMetadata(error: unknown): SafeProviderErrorMetadata {
  if (typeof error !== "object" || error === null) return {};
  const record = error as Record<string, unknown>;
  const safeToken = (value: unknown) =>
    typeof value === "string" && /^[a-zA-Z0-9_.:\[\]-]{1,80}$/.test(value)
      ? value
      : undefined;
  const metadata: SafeProviderErrorMetadata = {};
  if (typeof record.status === "number") metadata.providerStatus = record.status;
  const code = safeToken(record.code);
  const param = safeToken(record.param);
  if (code) metadata.providerCode = code;
  if (param) metadata.providerParam = param;
  return metadata;
}
