import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { getAssistantStatus, sendAssistantChat, verifyAssistantProvider } from '@workspace/api-client-react';
import type { AssistantInputMessage, AssistantProviderCheck, AssistantStatus } from '@workspace/api-client-react';

import { parseLocalCommand } from '@/lib/commands';
import { execute, installedApps, isServiceEnabled } from '@/lib/device';
import { describe, needsConfirmation, validate, warningFor, type Args, type ToolName } from '@/lib/policy';

export type Step = { id: string; label: string; warning?: string; status: 'waiting' | 'running' | 'done' | 'failed' | 'rejected'; note?: string };
export type Message = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  status?: 'thinking' | 'waiting' | 'running' | 'done' | 'failed' | 'cancelled';
  steps?: Step[];
};
export type Conversation = { id: string; title: string; updatedAt: number; messages: Message[] };

const CHATS_KEY = 'musaaed.conversations.v1';
const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
const emptyChat = (): Conversation => ({ id: newId(), title: 'محادثة جديدة', updatedAt: Date.now(), messages: [] });

type Value = {
  ready: boolean;
  conversations: Conversation[];
  current: Conversation;
  busy: boolean;
  assistantStatus: AssistantStatus | null;
  statusLoading: boolean;
  statusError: string;
  providerCheck: AssistantProviderCheck | null;
  providerCheckLoading: boolean;
  providerCheckError: string;
  refreshStatus(): Promise<void>;
  verifyProvider(): Promise<void>;
  send(text: string): Promise<void>;
  decide(approved: boolean): void;
  cancel(): void;
  newChat(): void;
  openChat(id: string): void;
  deleteChat(id: string): void;
};

const Ctx = createContext<Value | null>(null);

export function useAssistant() {
  const value = useContext(Ctx);
  if (!value) throw new Error('AssistantProvider missing');
  return value;
}

export function AssistantProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [current, setCurrent] = useState<Conversation>(emptyChat);
  const [busy, setBusy] = useState(false);
  const [assistantStatus, setAssistantStatus] = useState<AssistantStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [statusError, setStatusError] = useState('');
  const [providerCheck, setProviderCheck] = useState<AssistantProviderCheck | null>(null);
  const [providerCheckLoading, setProviderCheckLoading] = useState(false);
  const [providerCheckError, setProviderCheckError] = useState('');
  const pending = useRef<((ok: boolean) => void) | null>(null);
  const abort = useRef<AbortController | null>(null);
  const running = useRef(false);

  const refreshStatus = useCallback(async () => {
    setStatusLoading(true);
    setStatusError('');
    try {
      setAssistantStatus(await getAssistantStatus());
    } catch {
      setAssistantStatus(null);
      setStatusError('تعذر الوصول إلى خادم مساعد. تحقق من اتصال الشبكة ورابط الخادم.');
    } finally {
      setStatusLoading(false);
    }
  }, []);

  const verifyProvider = useCallback(async () => {
    setProviderCheckLoading(true);
    setProviderCheckError('');
    try {
      setProviderCheck(await verifyAssistantProvider());
    } catch {
      setProviderCheck(null);
      setProviderCheckError('تعذر إجراء اختبار المزوّد. تحقق من اتصال الخادم وحاول مجددًا.');
    } finally {
      setProviderCheckLoading(false);
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(CHATS_KEY);
        if (raw) {
          // Anything still in progress was interrupted; never resume an action.
          const saved = (JSON.parse(raw) as Conversation[]).map((c) => ({
            ...c,
            messages: c.messages.map((m) =>
              m.status === 'thinking' || m.status === 'waiting' || m.status === 'running'
                ? { ...m, status: 'cancelled' as const, text: m.text || 'توقفت المهمة قبل اكتمالها.' }
                : m),
          }));
          setConversations(saved);
          if (saved[0]) setCurrent(saved[0]);
        }
      } catch {}
      setReady(true);
    })();
  }, []);

  useEffect(() => { void refreshStatus(); }, [refreshStatus]);

  const persist = (list: Conversation[]) => {
    AsyncStorage.setItem(CHATS_KEY, JSON.stringify(list.slice(0, 50))).catch(() => {});
  };

  const commit = (chat: Conversation) => {
    const next = { ...chat, updatedAt: Date.now() };
    setCurrent(next);
    setConversations((list) => {
      const updated = [next, ...list.filter((c) => c.id !== next.id)];
      persist(updated);
      return updated;
    });
  };

  const send = async (input: string) => {
    const text = input.trim();
    if (!text || running.current || !ready) return;
    running.current = true;
    setBusy(true);
    const controller = new AbortController();
    abort.current = controller;

    const reply: Message = { id: newId(), role: 'assistant', text: '', status: 'thinking', steps: [] };
    const history = current.messages.slice(-12);
    let chat: Conversation = {
      ...current,
      title: current.messages.length ? current.title : text.slice(0, 40),
      messages: [...current.messages, { id: newId(), role: 'user', text }, reply],
    };
    commit(chat);

    const patch = (change: Partial<Message>) => {
      Object.assign(reply, change);
      chat = { ...chat, messages: chat.messages.map((m) => (m.id === reply.id ? { ...reply } : m)) };
      commit(chat);
    };

    let tainted = false;

    const runTool = async (name: string, args: Args): Promise<string> => {
      const invalid = validate(name, args);
      if (invalid) return invalid;
      const toolName = name as ToolName;
      const step: Step = { id: newId(), label: describe(toolName, args), warning: warningFor(toolName, args), status: 'running' };
      const update = (change: Partial<Step>, status: Message['status']) => {
        Object.assign(step, change);
        patch({ status, steps: [...reply.steps!.filter((s) => s.id !== step.id), { ...step }] });
      };

      if (needsConfirmation(toolName, tainted)) {
        update({ status: 'waiting' }, 'waiting');
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
        const approved = await new Promise<boolean>((resolve) => { pending.current = resolve; });
        pending.current = null;
        if (!approved || controller.signal.aborted) {
          update({ status: 'rejected' }, 'running');
          return 'رفض المستخدم هذا الإجراء.';
        }
      }
      update({ status: 'running' }, 'running');
      try {
        const result = await execute(toolName, args);
        if (toolName === 'read_screen') {
          tainted = true;
          update({ status: 'done' }, 'running');
        } else {
          update({ status: 'done', note: result }, 'running');
        }
        return result;
      } catch (error) {
        const message = error instanceof Error ? error.message : 'تعذر التنفيذ.';
        update({ status: 'failed', note: message }, 'running');
        return message;
      }
    };

    const finalStatus = () => {
      const steps = reply.steps ?? [];
      if (steps.some((s) => s.status === 'failed')) return 'failed' as const;
      if (steps.some((s) => s.status === 'rejected')) return 'cancelled' as const;
      return 'done' as const;
    };

    try {
      const local = parseLocalCommand(text, installedApps());
      if (local) {
        const result = await runTool(local.name, local.args);
        patch({ status: finalStatus(), text: result });
      } else {
        const messages: AssistantInputMessage[] = [
          ...history.filter((m) => m.text).map((m): AssistantInputMessage => ({ role: m.role, content: m.text })),
          { role: 'user', content: text },
        ];
        let answered = false;
        for (let round = 0; round < 5 && !answered && !controller.signal.aborted; round++) {
          const answer = await sendAssistantChat(
            { messages, screenControlsAvailable: isServiceEnabled() },
            { signal: controller.signal },
          );
          if (!answer.toolCalls.length) {
            patch({ status: finalStatus(), text: answer.content.trim() || 'انتهيت.' });
            answered = true;
            break;
          }
          messages.push({ role: 'assistant', content: answer.content, toolCalls: answer.toolCalls });
          for (const call of answer.toolCalls) {
            let args: Args = {};
            try { args = JSON.parse(call.arguments || '{}') ?? {}; } catch {}
            const result = controller.signal.aborted ? 'ألغى المستخدم المهمة.' : await runTool(call.name, args);
            messages.push({ role: 'tool', toolCallId: call.id, content: result });
          }
        }
        if (controller.signal.aborted) patch({ status: 'cancelled', text: 'أُلغيت المهمة.' });
        else if (!answered) patch({ status: 'failed', text: 'توقفت بعد خمس خطوات. قسّم الطلب إلى أجزاء أصغر.' });
      }
    } catch (error) {
      const raw = error instanceof Error ? error.message : '';
      const arabicDetail = raw.match(/:\s*([\u0600-\u06FF].*)$/)?.[1]?.trim();
      patch(controller.signal.aborted
        ? { status: 'cancelled', text: 'أُلغيت المهمة.' }
        : { status: 'failed', text: arabicDetail || 'تعذر الاتصال بخادم مساعد أو خدمة الذكاء الاصطناعي. راجع حالة الاتصال في الإعدادات.' });
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  const cancel = () => {
    abort.current?.abort();
    pending.current?.(false);
  };

  const value: Value = {
    ready, conversations, current, busy, assistantStatus, statusLoading, statusError,
    providerCheck, providerCheckLoading, providerCheckError, refreshStatus, verifyProvider, send, cancel,
    decide: (approved) => pending.current?.(approved),
    newChat: () => { if (!running.current) setCurrent(emptyChat()); },
    openChat: (id) => {
      const found = conversations.find((c) => c.id === id);
      if (found && !running.current) setCurrent(found);
    },
    deleteChat: (id) => {
      if (running.current) return;
      setConversations((list) => {
        const next = list.filter((c) => c.id !== id);
        persist(next);
        return next;
      });
      if (current.id === id) setCurrent(emptyChat());
    },
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
