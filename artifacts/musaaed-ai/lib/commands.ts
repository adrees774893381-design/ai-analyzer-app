// App catalogue and the few commands that work without an API key.

export type AppEntry = { label: string; packageName: string };

export const KNOWN_APPS: (AppEntry & { aliases: string[] })[] = [
  { label: 'واتساب', packageName: 'com.whatsapp', aliases: ['واتساب', 'الواتساب', 'واتس اب', 'whatsapp'] },
  { label: 'يوتيوب', packageName: 'com.google.android.youtube', aliases: ['يوتيوب', 'اليوتيوب', 'youtube'] },
  { label: 'كروم', packageName: 'com.android.chrome', aliases: ['كروم', 'المتصفح', 'chrome'] },
  { label: 'خرائط Google', packageName: 'com.google.android.apps.maps', aliases: ['الخرائط', 'خرائط', 'maps', 'google maps'] },
  { label: 'Gmail', packageName: 'com.google.android.gm', aliases: ['جيميل', 'البريد', 'gmail'] },
  { label: 'تيليجرام', packageName: 'org.telegram.messenger', aliases: ['تيليجرام', 'تلغرام', 'telegram'] },
  { label: 'إنستغرام', packageName: 'com.instagram.android', aliases: ['انستغرام', 'إنستغرام', 'انستقرام', 'instagram'] },
  { label: 'فيسبوك', packageName: 'com.facebook.katana', aliases: ['فيسبوك', 'الفيسبوك', 'facebook'] },
  { label: 'صور Google', packageName: 'com.google.android.apps.photos', aliases: ['الصور', 'photos'] },
];

const clean = (v: string) => v.trim().toLowerCase().replace(/[.!؟?]+$/, '').replace(/^(تطبيق|برنامج)\s+/, '');

export function findApp(query: string, installed: AppEntry[] = []): AppEntry | null {
  const q = clean(query);
  const known = KNOWN_APPS.find((a) => a.packageName === q || a.aliases.includes(q));
  if (known) return { label: known.label, packageName: known.packageName };
  return installed.find((a) => a.label.toLowerCase() === q || a.packageName === q) ?? null;
}

export type LocalCommand = { name: 'open_app' | 'web_search' | 'dial'; args: Record<string, string> };

export function parseLocalCommand(input: string, installed: AppEntry[] = []): LocalCommand | null {
  const text = input.trim();
  let m = text.match(/^(?:افتح|شغّل|شغل|open)\s+(.+)$/i);
  if (m) {
    const app = findApp(m[1], installed);
    return app ? { name: 'open_app', args: { app: app.label } } : null;
  }
  m = text.match(/^(?:ابحث عن|ابحث|search for)\s+(.+)$/i);
  if (m) return { name: 'web_search', args: { query: m[1] } };
  m = text.match(/^(?:اتصل بـ|اتصل ب|اتصل على|اتصل|call)\s*([+0-9٠-٩\s-]{3,})$/i);
  if (m) return { name: 'dial', args: { number: m[1].trim() } };
  return null;
}
