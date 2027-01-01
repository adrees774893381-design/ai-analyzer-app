// Pure safety rules. The model only *requests* actions; this file decides what
// is allowed and what needs the user's approval. No React Native imports here.

export type ToolName =
  | 'open_app' | 'web_search' | 'open_url' | 'compose_message' | 'dial'
  | 'open_settings' | 'read_screen' | 'tap_element' | 'type_text' | 'scroll';

export type Args = Record<string, string>;

export const SCREEN_TOOLS: ToolName[] = ['read_screen', 'tap_element', 'type_text', 'scroll'];

// Never automated on screen. The native service enforces the same list.
export const BLOCKED_PACKAGES = [
  'com.musaaed.ai', 'com.android.settings', 'com.android.vending',
  'com.android.packageinstaller', 'com.google.android.packageinstaller',
  'com.android.permissioncontroller', 'com.google.android.permissioncontroller',
];

const REQUIRED: Record<ToolName, string[]> = {
  open_app: ['app'], web_search: ['query'], open_url: ['url'],
  compose_message: ['channel', 'body'], dial: ['number'], open_settings: ['page'],
  read_screen: ['app'], tap_element: ['app', 'text'], type_text: ['app', 'text'],
  scroll: ['app', 'direction'],
};

export function normalizeDigits(value: string): string {
  return value.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}

const isPhone = (v: string) => /^\+?[0-9]{3,15}$/.test(normalizeDigits(v).replace(/[\s()-]/g, ''));

/** Returns an Arabic error, or null when the request is well formed. */
export function validate(name: string, args: Args): string | null {
  if (!Object.prototype.hasOwnProperty.call(REQUIRED, name)) return 'هذا الإجراء غير مدعوم.';
  for (const key of REQUIRED[name as ToolName]) {
    if (typeof args[key] !== 'string' || !args[key].trim()) return `بيانات ناقصة: ${key}`;
  }
  if (name === 'open_url' && !/^https:\/\/[^\s/]+/i.test(args.url)) return 'يُسمح بروابط https فقط.';
  if (name === 'dial' && !isPhone(args.number)) return 'رقم الهاتف غير صالح.';
  if (name === 'compose_message') {
    if (!['sms', 'whatsapp', 'email'].includes(args.channel)) return 'قناة المراسلة غير مدعومة.';
    if (args.channel !== 'email' && !args.to?.trim()) return 'أدخل رقم المستلم قبل تجهيز الرسالة.';
    if (args.channel !== 'email' && args.to && !isPhone(args.to)) return 'اكتب رقم المستلم بصيغة دولية.';
  }
  if (name === 'scroll' && !['up', 'down'].includes(args.direction)) return 'اتجاه التمرير غير صالح.';
  if (name === 'open_settings' && !['accessibility', 'wifi', 'bluetooth', 'app'].includes(args.page)) return 'صفحة الإعدادات غير مدعومة.';
  return null;
}

/**
 * `tainted` is true once screen content has entered the task: text on screen is
 * untrusted and could try to steer the model, so everything then needs approval.
 */
export function needsConfirmation(name: ToolName, tainted: boolean): boolean {
  if (tainted) return true;
  return !['open_app', 'web_search'].includes(name);
}

const RISKY = /(ارسال|إرسال|أرسل|ارسل|شراء|اشتر|ادفع|دفع|تحويل|حوّل|حذف|احذف|مسح|تأكيد|send|buy|pay|purchase|transfer|delete|remove|confirm|order|subscribe)/i;

export function warningFor(name: ToolName, args: Args): string | undefined {
  if (name === 'read_screen') return 'سيُرسل النص الظاهر على الشاشة إلى مزوّد الذكاء الاصطناعي. تأكد من خلوه من معلومات حساسة.';
  if ((name === 'tap_element' || name === 'type_text') && RISKY.test(args.text ?? '')) {
    return 'تنبيه: قد يؤدي هذا إلى إرسال أو دفع أو حذف لا يمكن التراجع عنه.';
  }
  if (name === 'compose_message') return 'سيُفتح تطبيق المراسلة بالنص جاهزًا، والإرسال النهائي بيدك.';
  if (name === 'dial') return 'سيُفتح لوحة الاتصال بالرقم، ولن يبدأ الاتصال تلقائيًا.';
  return undefined;
}

export function describe(name: ToolName, args: Args): string {
  switch (name) {
    case 'open_app': return `فتح تطبيق ${args.app}`;
    case 'web_search': return `البحث في الويب عن «${args.query}»`;
    case 'open_url': return `فتح الرابط ${args.url}`;
    case 'compose_message': return `تجهيز رسالة ${args.channel}${args.to ? ` إلى ${args.to}` : ''}:\n«${args.body}»`;
    case 'dial': return `تجهيز اتصال بالرقم ${args.number}`;
    case 'open_settings': return 'فتح إعدادات Android';
    case 'read_screen': return `قراءة شاشة ${args.app}`;
    case 'tap_element': return `الضغط على «${args.text}» في ${args.app}`;
    case 'type_text': return `كتابة «${args.text}» في ${args.app}`;
    case 'scroll': return `التمرير ${args.direction === 'up' ? 'للأعلى' : 'للأسفل'} في ${args.app}`;
  }
}
