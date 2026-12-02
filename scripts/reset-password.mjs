#!/usr/bin/env node
/**
 * Công cụ admin (chạy trên máy bạn, KHÔNG phải trong app).
 *
 *   node scripts/reset-password.mjs --list
 *   node scripts/reset-password.mjs <username> <matKhauMoi>
 *
 * Cần file serviceAccountKey.json:
 *   Firebase Console -> Project settings -> Service accounts
 *   -> "Generate new private key" -> lưu vào thư mục gốc project.
 *
 * File key đó có toàn quyền với project nên TUYỆT ĐỐI không commit.
 */

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
const KEY_PATH = process.env.FIREBASE_SERVICE_ACCOUNT || join(root, 'serviceAccountKey.json');
const EMAIL_DOMAIN = 'app.com';
const MIN_PASSWORD = 6;

const args = process.argv.slice(2);
const listMode = args.includes('--list') || args.includes('-l');
const positional = args.filter((a) => !a.startsWith('-'));
const username = positional[0];
const newPassword = positional[1];

function fail(msg) {
  console.error('\n❌ ' + msg + '\n');
  process.exit(1);
}

if (!existsSync(KEY_PATH)) {
  fail(
    'Không tìm thấy service account key.\n' +
      '  1. Firebase Console → Project settings → Service accounts\n' +
      '  2. Bấm "Generate new private key" → tải file JSON về\n' +
      '  3. Lưu thành: ' +
      KEY_PATH +
      '\n  (File này có quyền cao nhất với project — không commit lên GitHub)'
  );
}

if (!listMode && (!username || !newPassword)) {
  fail(
    'Thiếu tham số.\n' +
      '  Liệt kê: node scripts/reset-password.mjs --list\n' +
      '  Đổi:     node scripts/reset-password.mjs <username> <matKhauMoi>'
  );
}

if (!listMode && newPassword.length < MIN_PASSWORD) {
  fail('Mật khẩu phải có ít nhất ' + MIN_PASSWORD + ' ký tự.');
}

const serviceAccount = JSON.parse(readFileSync(KEY_PATH, 'utf8'));

// firebase-admin v14 tách subpath: app + auth
const { createRequire } = await import('node:module');
const requireCjs = createRequire(import.meta.url);
const { initializeApp, getApps, cert } = requireCjs('firebase-admin/app');
const { getAuth } = requireCjs('firebase-admin/auth');

if (getApps().length === 0) {
  initializeApp({ credential: cert(serviceAccount) });
}

const authClient = getAuth();

const normalize = (value) => String(value || '').trim().toLowerCase();

async function listUsers() {
  const rows = [];
  let pageToken;

  do {
    const page = await authClient.listUsers(1000, pageToken);
    page.users.forEach((user) => {
      const rawName = (user.email || '').replace('@' + EMAIL_DOMAIN, '') || '(không có email)';
      rows.push({
        username: rawName,
        uid: user.uid.slice(0, 12) + '…',
        'ngày tạo': user.metadata?.creationTime
          ? new Date(user.metadata.creationTime).toLocaleDateString('vi-VN')
          : '?',
        'đăng nhập cuối': user.metadata?.lastSignInTime
          ? new Date(user.metadata.lastSignInTime).toLocaleString('vi-VN')
          : 'chưa',
      });
    });
    pageToken = page.pageToken;
  } while (pageToken);

  if (rows.length === 0) {
    console.log('\nChưa có tài khoản nào.\n');
    return;
  }

  rows.sort((a, b) => a.username.localeCompare(b.username));
  console.log('\n📋 ' + rows.length + ' tài khoản:\n');
  console.table(rows);
}

async function resetPassword(name, password) {
  const email = normalize(name) + '@' + EMAIL_DOMAIN;

  let user;
  try {
    user = await authClient.getUserByEmail(email);
  } catch {
    fail('Không tìm thấy tài khoản "' + name + '" (email nội bộ: ' + email + ').');
  }

  await authClient.updateUser(user.uid, { password });

  console.log('\n✅ Đã đổi mật khẩu cho "' + name + '".');
  console.log('   uid: ' + user.uid);
  console.log('   Đăng nhập: ' + name + ' / (mật khẩu bạn vừa đặt)\n');
}

try {
  if (listMode) {
    await listUsers();
  } else {
    await resetPassword(username, newPassword);
  }
} catch (error) {
  fail(error?.message || String(error));
}
