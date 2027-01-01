import { Router, type IRouter, type RequestHandler } from "express";
import { TranscribeAssistantAudioBody } from "@workspace/api-zod";
import type { z } from "zod";
import { Buffer } from "node:buffer";
import {
  assistantProviderCheckResult,
  hasOpenAIIntegration,
  type AssistantProviderCheckCode,
  safeProviderErrorMetadata,
} from "../lib/assistant-config";
import {
  CHAT_MODEL,
  TRANSCRIPTION_MODEL,
  createAssistantChatHandler,
  createAssistantProviderCheckHandler,
} from "./assistant-chat";

const router: IRouter = Router();

type TranscriptionBody = z.infer<typeof TranscribeAssistantAudioBody>;

const buckets = new Map<string, { count: number; resetAt: number }>();

function limitByIp(max: number, windowMs: number) {
  const middleware: RequestHandler = (req, res, next) => {
    const now = Date.now();
    const key = req.ip || "unknown";
    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
    }
    bucket.count += 1;

    if (buckets.size > 2000) {
      for (const [candidate, value] of buckets) {
        if (value.resetAt <= now) buckets.delete(candidate);
      }
    }

    if (bucket.count > max) {
      res.setHeader("Retry-After", Math.ceil((bucket.resetAt - now) / 1000));
      res.status(429).json({ message: "تم تجاوز حد الطلبات مؤقتًا. حاول بعد قليل." });
      return;
    }
    next();
  };
  return middleware;
}

router.get("/assistant/status", (_req, res) => {
  res.json({
    available: hasOpenAIIntegration(),
    provider: "OpenAI عبر تكامل Replit",
    chatModel: CHAT_MODEL,
    transcriptionModel: TRANSCRIPTION_MODEL,
  });
});

router.post("/assistant/verify", limitByIp(3, 60_000), createAssistantProviderCheckHandler());
router.post("/assistant/chat", limitByIp(20, 60_000), createAssistantChatHandler());

router.post("/assistant/transcribe", limitByIp(8, 60 * 60_000), async (req, res) => {
  const parsed = TranscribeAssistantAudioBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: "ملف الصوت أو صيغته غير صالحة." });
    return;
  }
  if (!hasOpenAIIntegration()) {
    res.status(503).json({ message: "تحويل الصوت غير مهيأ على الخادم." });
    return;
  }

  const body: TranscriptionBody = parsed.data;
  const audio = Buffer.from(body.audioBase64, "base64");
  if (!audio.length || audio.length > 8 * 1024 * 1024) {
    res.status(400).json({ message: "حجم التسجيل غير مدعوم. الحد الأقصى 8 ميغابايت." });
    return;
  }

  try {
    const { speechToText } = await import("@workspace/integrations-openai-ai-server/audio");
    const text = await speechToText(audio, body.format, "ar");
    res.json({ text: text.trim() });
  } catch (error) {
    const metadata = safeProviderErrorMetadata(error);
    const status = metadata.providerStatus ?? 0;
    req.log?.error(metadata, "Assistant transcription provider request failed");
    res.status(status === 429 ? 503 : 502).json({
      message: status === 429
        ? "بلغت خدمة تحويل الصوت حد الاستخدام أو لا يتوفر رصيد كافٍ."
        : "تعذر تحويل الصوت. تحقق من اتصال الخادم وحاول تسجيل أمر أقصر.",
    });
  }
});

export default router;
