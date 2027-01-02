import { Feather } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import React, { useEffect, useState } from 'react';
import { Alert, AppState, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import { Button, Header, T } from '@/components/ui';
import { useAssistant } from '@/contexts/AssistantContext';
import { useColors } from '@/hooks/useColors';
import { hasNativeService, isServiceEnabled, openSettingsPage } from '@/lib/device';

const LEGACY_PROVIDER_KEY = 'musaaed.provider.v1';

export default function SettingsScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const {
    assistantStatus, statusLoading, statusError, refreshStatus,
    providerCheck, providerCheckLoading, providerCheckError, verifyProvider,
  } = useAssistant();
  const [message, setMessage] = useState('');
  const [enabled, setEnabled] = useState(isServiceEnabled);
  const [accessibilityConsent, setAccessibilityConsent] = useState(false);
  const [hasLegacyProviderSettings, setHasLegacyProviderSettings] = useState(false);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') setEnabled(isServiceEnabled()); });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    SecureStore.getItemAsync(LEGACY_PROVIDER_KEY)
      .then((value) => setHasLegacyProviderSettings(Boolean(value)))
      .catch(() => setHasLegacyProviderSettings(false));
  }, []);

  const clearLegacyProviderKey = () => {
    Alert.alert(
      'حذف إعداد قديم؟',
      'سيُحذف مفتاح المزوّد وإعداداته القديمة المحفوظة على هذا الجهاز فقط. لن يتأثر سجل المحادثات.',
      [
        { text: 'إلغاء', style: 'cancel' },
        {
          text: 'حذف الإعداد القديم',
          style: 'destructive',
          onPress: () => {
            SecureStore.deleteItemAsync(LEGACY_PROVIDER_KEY)
              .then(() => setMessage('حُذف إعداد المزوّد القديم من هذا الجهاز.'))
              .catch(() => setMessage('تعذر حذف الإعداد القديم.'));
          },
        },
      ],
    );
  };

  const card = [styles.card, { backgroundColor: c.card, borderColor: c.border }];

  return (
    <View style={[styles.flex, { backgroundColor: c.background }]}>
      <Header title="الإعدادات" back />
      <KeyboardAwareScrollViewCompat bottomOffset={20}
        contentContainerStyle={[styles.content, { paddingBottom: (Platform.OS === 'web' ? 34 : insets.bottom) + 24 }]}>
        <View style={card}>
          <T weight="bold" style={styles.heading}>مزوّد الذكاء الاصطناعي</T>
          <T muted>
            لا يُطلب منك إدخال مفتاح API في التطبيق. يرسل التطبيق الطلبات إلى خادم مساعد؛ ويستخدم الخادم تكامل OpenAI المُدار من Replit. تُرسل رسائلك والتسجيلات الصوتية التي تختار إرسالها لمعالجتها، ويُحتسب الاستخدام على أرصدة Replit.
          </T>
          <View style={[styles.statusBox, { borderColor: c.border, backgroundColor: c.background }]}>
            <T weight="medium">
              {statusLoading ? 'جارٍ فحص إعداد الخادم…'
                : assistantStatus?.available ? 'إعداد خدمة الذكاء موجود على الخادم'
                  : assistantStatus ? 'خدمة الذكاء غير مهيّأة على الخادم'
                    : 'تعذر الوصول إلى خادم مساعد'}
            </T>
            {assistantStatus ? (
              <T muted style={styles.small}>
                {assistantStatus.provider}{'\n'}
                المحادثة: {assistantStatus.chatModel}{'\n'}
                الصوت: {assistantStatus.transcriptionModel}
              </T>
            ) : null}
            {statusError ? <T style={{ color: c.destructive }}>{statusError}</T> : null}
            <T muted style={styles.small}>
              فحص الإعداد لا يرسل طلبًا إلى النموذج. اختبار المزوّد أدناه يرسل طلبًا قصيرًا وقد يُحتسب ضمن استخدام الخدمة.
            </T>
          </View>
          <Button title={statusLoading ? 'جارٍ الفحص…' : 'فحص اتصال الخادم'} onPress={refreshStatus} disabled={statusLoading} />
          {providerCheck ? (
            <T style={{ color: providerCheck.reachable ? c.primary : c.destructive }}>
              {providerCheck.code === 'ready' ? 'نجح طلب الاختبار ووصل رد من المزوّد.'
                : providerCheck.code === 'missing_configuration' ? 'تكامل OpenAI غير مُهيّأ على الخادم.'
                  : providerCheck.code === 'rate_limited' ? 'حدّ المزوّد من الطلبات؛ حاول لاحقًا.'
                    : providerCheck.code === 'empty_response' ? 'وصل الطلب دون محتوى رد.'
                      : 'تعذر على الخادم الوصول إلى المزوّد.'}
            </T>
          ) : null}
          {providerCheckError ? <T style={{ color: c.destructive }}>{providerCheckError}</T> : null}
          <Button
            title={providerCheckLoading ? 'جارٍ اختبار المزوّد…' : 'اختبار استجابة المزوّد'}
            onPress={verifyProvider}
            disabled={providerCheckLoading || statusLoading || !assistantStatus?.available}
            variant="secondary"
          />
          {hasLegacyProviderSettings ? (
            <Button title="حذف مفتاح وإعداد قديم من هذا الجهاز" variant="secondary" onPress={clearLegacyProviderKey} />
          ) : null}
          {message ? <T style={{ color: c.accent }}>{message}</T> : null}
        </View>

        <View style={card}>
          <T weight="bold" style={styles.heading}>التفاعل مع الشاشة</T>
          <T weight="medium" style={{ color: enabled ? c.primary : c.accent }}>
            {!hasNativeService ? 'غير متاح في هذه النسخة (المعاينة)' : enabled ? 'الخدمة مفعّلة' : 'الخدمة غير مفعّلة'}
          </T>
          <T muted>
            عند تفعيل خدمة Android يدويًا، يستطيع مساعد تنفيذ إجراء واحد في تطبيق تختاره عند طلبك فقط. لا يراقب الشاشة تلقائيًا ولا يعمل كمتحكم عام بالهاتف. قراءة الشاشة قد تُرسل نصًا خاصًا إلى خادم الذكاء الاصطناعي لمعالجة طلبك.
          </T>
          {hasNativeService ? (
            <>
              <T muted>
                الخدمة لا تعمل قبل تفعيلك اليدوي. لن تُفعّل نفسها. يعرض Android تحذيرًا رسميًا قبل التفعيل. لا يمكنها قراءة حقول كلمات المرور، وقد تمنع التطبيقات الحساسة أو صفحات الدفع بعض الإجراءات.
              </T>
              <T muted>للتفعيل: وافق أدناه، افتح إعدادات إمكانية الوصول، اختر «ادريس القراضي - التفاعل مع الشاشة»، ثم فعّل الخدمة ووافق على تأكيد Android. أوقفها من الإعدادات نفسها في أي وقت. في Android 13+ قد يلزم السماح بالإعدادات المقيّدة من معلومات التطبيق.</T>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: accessibilityConsent }}
                onPress={() => setAccessibilityConsent((value) => !value)}
                style={styles.consent}
              >
                <Feather name={accessibilityConsent ? 'check-square' : 'square'} size={20} color={c.primary} />
                <T style={styles.flex}>قرأت الشرح وأوافق على فتح إعدادات إمكانية الوصول لتفعيل الخدمة يدويًا.</T>
              </Pressable>
              <Button
                title="افتح إعدادات إمكانية الوصول"
                disabled={!accessibilityConsent}
                onPress={() => openSettingsPage('accessibility').catch(() => setMessage('تعذر فتح إعدادات Android.'))}
              />
              <Button title="معلومات التطبيق" variant="secondary" onPress={() => openSettingsPage('app').catch(() => {})} />
            </>
          ) : (
            <T muted>تحتاج إلى APK مخصص. خدمة الوصول والتفاعل مع الشاشة غير متاحة في معاينة Expo Go.</T>
          )}
        </View>

        <View style={card}>
          <T weight="bold" style={styles.heading}>حدود يجب معرفتها</T>
          <T muted>
            Android يقيّد التطبيقات وما يمكن لخدمة الوصول فعله؛ قد تحجب التطبيقات محتواها، ولا يوجد تحكم كامل أو تشغيل خفي في الخلفية. لا تُرسل الرسائل ولا تبدأ المكالمات تلقائيًا. لا ينفّذ مساعد المشتريات أو التحويلات أو حذف الملفات. يتطلب كل إجراء شاشة موافقتك داخل التطبيق، وتبقى الأفعال النهائية الحساسة بيدك.
          </T>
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
  small: { fontSize: 13, lineHeight: 21 },
  statusBox: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 8 },
  consent: { flexDirection: 'row-reverse', alignItems: 'flex-start', gap: 10, paddingVertical: 6 },
});
