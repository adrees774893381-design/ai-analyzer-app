import { Feather } from '@expo/vector-icons';
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import { Image } from 'expo-image';
import { File } from 'expo-file-system';
import { useRouter } from 'expo-router';
import { transcribeAssistantAudio } from '@workspace/api-client-react';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, font, Header, IconButton, T } from '@/components/ui';
import { useAssistant, type Message, type Step } from '@/contexts/AssistantContext';
import { useColors } from '@/hooks/useColors';
import { openSettingsPage } from '@/lib/device';

const STATUS = { thinking: 'يفكّر', waiting: 'بانتظار موافقتك', running: 'قيد التنفيذ', done: 'اكتملت', failed: 'تعذرت', cancelled: 'أُلغيت' };
const STEP_ICON = { waiting: 'shield', running: 'loader', done: 'check-circle', failed: 'alert-circle', rejected: 'x-circle' } as const;
const SUGGESTIONS = ['افتح يوتيوب', 'ابحث عن مواقيت الصلاة في صنعاء', 'جهّز رسالة لصديقي أنني سأتأخر'];

function StepRow({ step }: { step: Step }) {
  const c = useColors();
  const { decide } = useAssistant();
  const tone = step.status === 'done' ? c.primary : step.status === 'failed' ? c.destructive : c.accent;
  return (
    <View style={[styles.step, { borderColor: step.status === 'waiting' ? c.accent : c.border }]}>
      <View style={styles.row}>
        <Feather name={STEP_ICON[step.status]} size={18} color={tone} />
        <T weight="medium" style={styles.flex}>{step.label}</T>
      </View>
      {step.note ? <T muted style={styles.small}>{step.note}</T> : null}
      {step.status === 'waiting' ? (
        <>
          {step.warning ? <T style={[styles.small, { color: c.accent }]}>{step.warning}</T> : null}
          <View style={styles.row}>
            <View style={styles.flex}><Button title="أوافق، نفّذ" onPress={() => decide(true)} /></View>
            <View style={styles.flex}><Button title="رفض" variant="secondary" onPress={() => decide(false)} /></View>
          </View>
        </>
      ) : null}
    </View>
  );
}

function Bubble({ message }: { message: Message }) {
  const c = useColors();
  if (message.role === 'user') {
    return (
      <View style={[styles.user, { backgroundColor: c.primary }]}>
        <T style={{ color: c.primaryForeground }}>{message.text}</T>
      </View>
    );
  }
  const active = message.status === 'thinking' || message.status === 'running';
  return (
    <View style={[styles.reply, { backgroundColor: c.card, borderColor: c.border }]}>
      {message.status ? (
        <View style={styles.row}>
          {active ? <ActivityIndicator size="small" color={c.primary} /> : null}
          <T muted style={styles.small}>{STATUS[message.status]}</T>
        </View>
      ) : null}
      {message.steps?.map((s) => <StepRow key={s.id} step={s} />)}
      {message.text ? <T selectable>{message.text}</T> : null}
    </View>
  );
}

export default function ChatScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const {
    ready, current, busy, assistantStatus, statusLoading, statusError, send, cancel, newChat,
  } = useAssistant();
  const [draft, setDraft] = useState('');
  const [voice, setVoice] = useState<'idle' | 'recording' | 'transcribing'>('idle');
  const [notice, setNotice] = useState<{ text: string; settings?: boolean } | null>(null);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recording = useRef(false);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const stopRecording = async () => {
    if (!recording.current) return;
    recording.current = false;
    if (timer.current) clearTimeout(timer.current);
    setVoice('transcribing');
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false });
      if (!recorder.uri) throw new Error('لم يُحفظ التسجيل.');
      const file = new File(recorder.uri);
      if (file.size && file.size > 8 * 1024 * 1024) {
        throw new Error('التسجيل أطول أو أكبر من الحد المدعوم. سجّل أمرًا أقصر.');
      }
      const extension = file.extension.toLowerCase();
      const format = extension === '.wav' ? 'wav' : extension === '.mp3' ? 'mp3' : 'mp4';
      const { text } = await transcribeAssistantAudio({
        audioBase64: await file.base64(),
        format,
      });
      if (text) setDraft((d) => (d ? `${d} ${text}` : text));
      else setNotice({ text: 'لم أسمع كلامًا واضحًا.' });
    } catch (e) {
      const raw = e instanceof Error ? e.message : '';
      const arabicDetail = raw.match(/:\s*([\u0600-\u06FF].*)$/)?.[1]?.trim();
      setNotice({ text: arabicDetail || (e instanceof Error && /[\u0600-\u06FF]/.test(raw) ? raw : 'تعذر تحويل الصوت. راجع حالة اتصال الخادم في الإعدادات.') });
    }
    setVoice('idle');
  };

  const startRecording = async () => {
    setNotice(null);
    if (Platform.OS === 'web') return setNotice({ text: 'الإدخال الصوتي يعمل على الهاتف فقط.' });
    if (!assistantStatus?.available) {
      return setNotice({
        text: statusLoading ? 'أتحقق من اتصال الخادم أولًا.' : 'خدمة الصوت غير مهيّأة. تحقق من اتصال الخادم في الإعدادات.',
        settings: true,
      });
    }
    try {
      const permission = await AudioModule.requestRecordingPermissionsAsync();
      if (!permission.granted) {
        return setNotice({ text: 'اسمح باستخدام الميكروفون لتسجيل أمرك.', settings: !permission.canAskAgain });
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      recording.current = true;
      setVoice('recording');
      timer.current = setTimeout(stopRecording, 60000);
    } catch {
      setNotice({ text: 'تعذر بدء التسجيل.' });
    }
  };

  const submit = (text: string) => {
    if (busy || !ready || !text.trim()) return;
    setDraft('');
    setNotice(null);
    send(text);
  };

  const data = [...current.messages].reverse();

  return (
    <View style={[styles.flex, { backgroundColor: c.background }]}>
      <Header title="مساعد" actions={
        <>
          <IconButton icon="edit" label="محادثة جديدة" onPress={newChat} disabled={busy} />
          <IconButton icon="clock" label="السجل" onPress={() => router.push('/history')} />
          <IconButton icon="settings" label="الإعدادات" onPress={() => router.push('/settings')} />
        </>
      } />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="حالة اتصال مساعد، اضغط لفتح الإعدادات"
        onPress={() => router.push('/settings')}
        style={[styles.connection, { borderBottomColor: c.border }]}
      >
        <View style={[styles.statusDot, {
          backgroundColor: assistantStatus?.available ? c.primary : statusLoading ? c.accent : c.destructive,
        }]} />
        <T muted style={[styles.small, styles.flex]}>
          {statusLoading ? 'جارٍ فحص خادم مساعد'
            : assistantStatus?.available ? 'الخادم مُهيّأ — اتصال المزوّد الفعلي يظهر عند إرسال الطلب'
              : assistantStatus ? 'خدمة الذكاء غير مهيّأة على الخادم'
                : statusError || 'تعذر فحص اتصال الخادم'}
        </T>
      </Pressable>
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        {data.length === 0 ? (
          <View style={styles.empty}>
            <Image source={require('@/assets/images/icon.png')} style={styles.logo} />
            <T muted style={[styles.center, styles.tagline]}>مساعدك الذكي… معك أينما كنت</T>
            <T weight="bold" style={styles.greeting}>كيف أساعدك؟</T>
            <T muted style={styles.center}>اكتب أو سجّل أمرًا. أطلب موافقتك قبل أي إجراء مهم.</T>
            {SUGGESTIONS.map((s) => (
              <Pressable key={s} onPress={() => setDraft(s)} style={({ pressed }) => [styles.chip, { borderColor: c.border, backgroundColor: c.card, opacity: pressed ? 0.6 : 1 }]}>
                <T>{s}</T>
              </Pressable>
            ))}
          </View>
        ) : (
          <FlatList
            inverted data={data} keyExtractor={(m) => m.id}
            renderItem={({ item }) => <Bubble message={item} />}
            contentContainerStyle={styles.list}
            keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" />
        )}
        <View style={[styles.composer, { borderTopColor: c.border, paddingBottom: (Platform.OS === 'web' ? 34 : insets.bottom) + 8 }]}>
          {notice ? (
            <View style={styles.row}>
              <T style={[styles.flex, styles.small, { color: c.accent }]}>{notice.text}</T>
              {notice.settings ? <Button title="الإعدادات" variant="secondary" onPress={() => openSettingsPage('app').catch(() => {})} /> : null}
            </View>
          ) : null}
          {voice !== 'idle' ? <T muted style={styles.small}>{voice === 'recording' ? 'أستمع... اضغط للإيقاف (حتى دقيقة)' : 'أحوّل الصوت إلى نص...'}</T> : null}
          <View style={styles.inputRow}>
            <TextInput
              testID="command-input" value={draft} onChangeText={setDraft} multiline
              maxLength={12000}
              placeholder="اكتب أمرك هنا" placeholderTextColor={c.mutedForeground}
              style={[styles.input, { color: c.foreground, backgroundColor: c.card, borderColor: c.border }]} />
            <Pressable
              accessibilityRole="button" accessibilityLabel={voice === 'recording' ? 'إيقاف التسجيل' : 'تسجيل صوتي'}
              disabled={voice === 'transcribing'} onPress={voice === 'recording' ? stopRecording : startRecording}
              style={[styles.round, { backgroundColor: voice === 'recording' ? c.destructive : c.secondary }]}>
              {voice === 'transcribing' ? <ActivityIndicator color={c.primary} />
                : <Feather name={voice === 'recording' ? 'square' : 'mic'} size={20} color={voice === 'recording' ? c.destructiveForeground : c.secondaryForeground} />}
            </Pressable>
            <Pressable
              accessibilityRole="button" accessibilityLabel={busy ? 'إلغاء المهمة' : 'إرسال'}
              disabled={!busy && (!draft.trim() || !ready)} onPress={busy ? cancel : () => submit(draft)}
              style={[styles.round, { backgroundColor: busy ? c.accent : c.primary, opacity: !busy && !draft.trim() ? 0.4 : 1 }]}>
              <Feather name={busy ? 'x' : 'arrow-up'} size={22} color={busy ? c.accentForeground : c.primaryForeground} />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8 },
  small: { fontSize: 13, lineHeight: 21 },
  center: { textAlign: 'center' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 10 },
  logo: { width: 84, height: 84, borderRadius: 22 },
  greeting: { fontSize: 24, lineHeight: 38, textAlign: 'center' },
  tagline: { fontSize: 14, lineHeight: 22 },
  chip: { alignSelf: 'stretch', borderWidth: 1, borderRadius: 14, padding: 12 },
  list: { padding: 14, gap: 12 },
  user: { alignSelf: 'flex-start', maxWidth: '85%', borderRadius: 18, borderTopLeftRadius: 4, paddingHorizontal: 14, paddingVertical: 10 },
  reply: { alignSelf: 'flex-end', width: '92%', borderWidth: 1, borderRadius: 18, borderTopRightRadius: 4, padding: 12, gap: 8 },
  step: { borderWidth: 1, borderRadius: 12, padding: 10, gap: 8 },
  composer: { paddingHorizontal: 12, paddingTop: 8, gap: 6, borderTopWidth: StyleSheet.hairlineWidth },
  connection: { minHeight: 34, paddingHorizontal: 14, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row-reverse', alignItems: 'center', gap: 8 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  inputRow: { flexDirection: 'row-reverse', alignItems: 'flex-end', gap: 8 },
  input: { flex: 1, minHeight: 48, maxHeight: 120, borderWidth: 1, borderRadius: 24, paddingHorizontal: 16, paddingVertical: 12, fontFamily: font.regular, fontSize: 15, textAlign: 'right', writingDirection: 'rtl' },
  round: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
});
