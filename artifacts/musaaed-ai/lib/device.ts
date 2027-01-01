import * as IntentLauncher from 'expo-intent-launcher';
import { Linking, Platform } from 'react-native';

import accessibility from '@/modules/musaaed-accessibility';
import { findApp, KNOWN_APPS, type AppEntry } from './commands';
import { BLOCKED_PACKAGES, normalizeDigits, SCREEN_TOOLS, type Args, type ToolName } from './policy';

export const hasNativeService = accessibility !== null;
export const isServiceEnabled = () => accessibility?.isEnabled() ?? false;
export const installedApps = (): AppEntry[] => accessibility?.listApps() ?? [];

export async function openSettingsPage(page: string) {
  if (Platform.OS !== 'android') throw new Error('هذه الميزة تعمل على Android فقط.');
  if (page === 'app') return Linking.openSettings();
  const action = {
    accessibility: 'android.settings.ACCESSIBILITY_SETTINGS',
    wifi: 'android.settings.WIFI_SETTINGS',
    bluetooth: 'android.settings.BLUETOOTH_SETTINGS',
  }[page];
  await IntentLauncher.startActivityAsync(action!);
}

/** Runs an already validated and (when required) approved action. */
export async function execute(name: ToolName, args: Args): Promise<string> {
  if (SCREEN_TOOLS.includes(name)) {
    if (!accessibility) throw new Error('التحكم بالشاشة يحتاج نسخة Android المبنية خصيصًا (APK)، ولا يعمل في المعاينة.');
    if (!accessibility.isEnabled()) throw new Error('فعّل خدمة مساعد من إعدادات إمكانية الوصول أولًا.');
    const app = findApp(args.app, installedApps());
    if (!app) throw new Error(`لم أجد تطبيق ${args.app}.`);
    if (BLOCKED_PACKAGES.includes(app.packageName)) throw new Error('هذا التطبيق محظور على التحكم بالشاشة.');
    return accessibility.runAction(name, app.packageName, args.text ?? args.direction ?? '');
  }

  switch (name) {
    case 'open_app': {
      if (Platform.OS !== 'android') throw new Error('فتح التطبيقات يعمل على Android فقط.');
      const app = findApp(args.app, installedApps());
      if (!app) {
        throw new Error(`لا أعرف تطبيق «${args.app}». المتاح: ${KNOWN_APPS.map((a) => a.label).join('، ')}.`);
      }
      try {
        await IntentLauncher.openApplication(app.packageName);
      } catch {
        throw new Error(`تعذر فتح ${app.label}. قد لا يكون مثبتًا أو يمنع Android الوصول إليه.`);
      }
      return `طلبت من Android فتح ${app.label}.`;
    }
    case 'web_search':
      await Linking.openURL(`https://www.google.com/search?q=${encodeURIComponent(args.query)}`);
      return 'فتحت نتائج البحث.';
    case 'open_url':
      await Linking.openURL(args.url);
      return 'فتحت الرابط.';
    case 'dial':
      await Linking.openURL(`tel:${normalizeDigits(args.number).replace(/[\s()-]/g, '')}`);
      return 'فتحت لوحة الاتصال. اضغط زر الاتصال إن أردت.';
    case 'compose_message': {
      const to = normalizeDigits(args.to ?? '').replace(/[\s()-]/g, '');
      const body = encodeURIComponent(args.body);
      const url =
        args.channel === 'sms' ? `sms:${to}?body=${body}`
        : args.channel === 'whatsapp' ? `https://wa.me/${to.replace('+', '')}?text=${body}`
        : `mailto:${encodeURIComponent(args.to ?? '')}?body=${body}`;
      await Linking.openURL(url);
      return 'جهّزت الرسالة ولم تُرسل. راجعها واضغط إرسال بنفسك.';
    }
    case 'open_settings':
      await openSettingsPage(args.page);
      return 'فتحت الإعدادات.';
    default:
      throw new Error('إجراء غير مدعوم.');
  }
}
