const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const profile = require('../eas.json').build.preview;
const cwd = path.resolve(__dirname, '..');
const read = (...args) => JSON.parse(execFileSync('pnpm', ['exec', ...args, '--json'], {
  cwd, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024,
}));

const origin = process.env.EXPO_PUBLIC_API_BASE_URL;
if (origin) {
  assert.ok(/^https:\/\/[^/?#@\\\s]+$/.test(origin) && new URL(origin).origin === origin,
    'Expected only an HTTPS origin without credentials, path or trailing slash.');
} else {
  console.warn('No API origin supplied: standalone chat and transcription need a reachable API.');
}
assert.equal(profile.distribution, 'internal');
assert.equal(profile.android.buildType, 'apk');
const config = read('expo', 'config');
assert.equal(config.android.package, 'com.musaaed.ai');
assert.ok(config.android.versionCode > 0);
assert.ok(config.android.permissions.includes('android.permission.RECORD_AUDIO'));
const linked = read('expo-modules-autolinking', 'resolve', '--platform', 'android');
assert.ok(linked.modules.some(m => m.projects?.some(p => p.modules?.some(
  entry => entry.classifier === 'expo.modules.musaaed.MusaaedAccessibilityModule'
))), 'Missing Musaaed Android module');
console.log('Android profile, app identity, microphone and Expo autolinking verified.');
