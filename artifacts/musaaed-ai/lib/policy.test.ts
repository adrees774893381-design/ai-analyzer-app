import assert from "node:assert/strict";
import test from "node:test";

import { parseLocalCommand } from "./commands";
import { needsConfirmation, validate, warningFor } from "./policy";

test("recognizes safe local Android commands without sending them to AI", () => {
  assert.deepEqual(parseLocalCommand("افتح يوتيوب"), {
    name: "open_app",
    args: { app: "يوتيوب" },
  });
  assert.deepEqual(parseLocalCommand("ابحث عن الطقس"), {
    name: "web_search",
    args: { query: "الطقس" },
  });
});

test("requires a recipient for SMS and WhatsApp drafts", () => {
  assert.equal(
    validate("compose_message", { channel: "sms", body: "سأتأخر" }),
    "أدخل رقم المستلم قبل تجهيز الرسالة.",
  );
  assert.equal(
    validate("compose_message", { channel: "whatsapp", to: "+967711234567", body: "سأتأخر" }),
    null,
  );
});

test("requires approval for every screen operation and sensitive typed actions", () => {
  assert.equal(needsConfirmation("open_app", false), false);
  assert.equal(needsConfirmation("scroll", false), true);
  assert.equal(needsConfirmation("tap_element", false), true);
  assert.equal(needsConfirmation("read_screen", true), true);
  assert.match(warningFor("tap_element", { text: "تأكيد الدفع" }) ?? "", /إرسال أو دفع أو حذف/);
});

test("rejects unsupported actions and non-HTTPS navigation", () => {
  assert.equal(validate("delete_file", {}), "هذا الإجراء غير مدعوم.");
  assert.equal(validate("open_url", { url: "http://example.com" }), "يُسمح بروابط https فقط.");
});
