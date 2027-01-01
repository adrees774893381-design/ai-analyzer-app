import React, { useEffect, useState } from 'react';
import { AppState, Platform, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import { Button, font, Header, T } from '@/components/ui';
import { useAssistant } from '@/contexts/AssistantContext';
import { useColors } from '@/hooks/useColors';
import { hasNativeService, isServiceEnabled, openSettingsPage } from '@/lib/device';
import { DEFAULT_CONFIG } from '@/lib/provider';

function Field({ label, value, onChange, secret, placeholder }: {
  label: string; value: string; onChange(v: string): void; secret?: boolean; placeholder?: string;
}) {
  const c = useColors();
  return (
    <View style={styles.field}>
      <T weight="medium">{label}</T>
      <TextInput
        accessibilityLabel={label} value={value} onChangeText={onChange} secureTextEntry={secret}
        autoCapitalize="none" autoCorrect={false} placeholder={placeholder} placeholderTextColor={c.mutedForeground}
        style={[styles.input, { color: c.foreground, borderColor: c.border, backgroundColor: c.background }]} />
    </View>
  );
}

export default function SettingsScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { config, saveConfig } = useAssistant();
  const [key, setKey] = useState('');
  const [baseUrl, setBaseUrl] = useState(config.baseUrl);
  const [model, setModel] = useState(config.model);
  const [voiceModel, setVoiceModel] = useState(config.voiceModel);
  const [message, setMessage] = useState('');
  const [enabled, setEnabled] = useState(isServiceEnabled);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') setEnabled(isServiceEnabled()); });
    return () => sub.remove();
  }, []);

  const save = async () => {
    const url = baseUrl.trim().replace(/\/+$/, '');
    if (!/^https:\/\/[^\s/@?#]+(\/[^\s?#]*)?$/i.test(url)) return setMessage('عنوان المزوّد يجب أن يبدأ بـ https://');
    // A saved key is never carried over to a different address.
    const apiKey = key.trim() || (url === config.baseUrl ? config.apiKey : '');
    if (!apiKey) return setMessage('أدخل مفتاح API لهذا المزوّد.');
    try {
      await saveConfig({ apiKey, baseUrl: url, model: model.trim() || DEFAULT_CONFIG.model, voiceModel: voiceModel.trim() || DEFAULT_CONFIG.voiceModel });
      setKey('');
      setMessage(Platform.OS === 'web' ? 'حُفظ لهذه الجلسة فقط في المتصفح.' : 'حُفظ المفتاح مشفرًا على هذا الجهاز.');
    } catch {
      setMessage('تعذر حفظ الإعدادات.');
    }
  };

  const remove = async () => {
    try {
      await saveConfig({ ...config, apiKey: '' });
      setMessage('حُذف المفتاح.');
    } catch {
      setMessage('تعذر حذف المفتاح.');
    }
  };

  const card = [styles.card, { backgroundColor: c.card, borderColor: c.border }];

  return (
    <View style={[styles.flex, { backgroundColor: c.background }]}>
      <Header title="الإعدادات" back />
      <KeyboardAwareScrollViewCompat bottomOffset={20}
        contentContainerStyle={[styles.content, { paddingBottom: (Platform.OS === 'web' ? 34 : insets.bottom) + 24 }]}>
        <View style={card}>
          <T weight="bold" style={styles.heading}>مزوّد الذكاء الاصطناعي</T>
          <T muted>أي مزوّد متوافق مع واجهة OpenAI. تُرسل إليه رسائلك وتسجيلاتك، وتُحتسب التكلفة على حسابك.</T>
          <Field label="مفتاح API" value={key} onChange={setKey} secret placeholder={config.apiKey ? 'محفوظ. اتركه فارغًا للإبقاء عليه' : 'الصق المفتاح'} />
          <Field label="عنوان المزوّد" value={baseUrl} onChange={setBaseUrl} />
          <Field label="نموذج المحادثة" value={model} onChange={setModel} />
          <Field label="نموذج تحويل الصوت" value={voiceModel} onChange={setVoiceModel} />
          <Button title="حفظ" onPress={save} />
          {config.apiKey ? <Button title="حذف المفتاح" variant="secondary" onPress={remove} /> : null}
          {message ? <T style={{ color: c.accent }}>{message}</T> : null}
        </View>

        <View style={card}>
          <T weight="bold" style={styles.heading}>التفاعل مع الشاشة</T>
          <T weight="medium" style={{ color: enabled ? c.primary : c.accent }}>
            {!hasNativeService ? 'غير متاح في هذه النسخة (المعاينة)' : enabled ? 'الخدمة مفعّلة' : 'الخدمة غير مفعّلة'}
          </T>
          <T muted>
            خدمة إمكانية الوصول تسمح لمساعد بقراءة النص الظاهر والضغط والكتابة والتمرير في تطبيق توافق عليه. قد يتضمن النص معلومات خاصة، ويُرسل إلى مزوّدك بعد موافقتك. يمكنك إيقافها من إعدادات Android في أي وقت.
          </T>
          {hasNativeService ? (
            <>
              <T muted>1. اضغط الزر أدناه.{'\n'}2. اختر «التطبيقات المثبتة» ثم «مساعد».{'\n'}3. فعّل الخدمة ووافق على تنبيه Android.{'\n'}في Android 13 وأحدث، إن ظهر «إعداد مقيّد»: افتح معلومات التطبيق، ثم القائمة، ثم «السماح بالإعدادات المقيّدة».</T>
              <Button title="أفهم، افتح إعدادات الوصول" onPress={() => openSettingsPage('accessibility').catch(() => setMessage('تعذر فتح الإعدادات.'))} />
              <Button title="معلومات التطبيق" variant="secondary" onPress={() => openSettingsPage('app').catch(() => {})} />
            </>
          ) : (
            <T muted>تحتاج إلى ملف APK مبني خصيصًا للتطبيق. تطبيق المعاينة Expo Go لا يمكنه تشغيل هذه الخدمة.</T>
          )}
        </View>

        <View style={card}>
          <T weight="bold" style={styles.heading}>حدود يجب معرفتها</T>
          <T muted>لا يملك مساعد تحكمًا كاملًا بالهاتف ولا يعمل في الخلفية. بعض التطبيقات تحجب محتواها. الرسائل تُجهَّز ولا تُرسل، والمكالمات لا تبدأ تلقائيًا. المشتريات والتحويلات وحذف الملفات تقوم بها بنفسك.</T>
        </View>
      </KeyboardAwareScrollViewCompat>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: 14, gap: 14 },
  card: { borderWidth: 1, borderRadius: 18, padding: 16, gap: 12 },
  heading: { fontSize: 18, lineHeight: 28 },
  field: { gap: 4 },
  input: { minHeight: 48, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, textAlign: 'left', fontFamily: font.regular },
});
