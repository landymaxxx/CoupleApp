import AsyncStorage from '@react-native-async-storage/async-storage';
import { get, ref, set } from 'firebase/database';

import { auth, db } from '../../firebase';

/**
 * Tuỳ chọn cá nhân: mỗi tài khoản tự bật/tắt duyệt web.
 *
 * Lưu ở `users/{uid}/prefs/webSearch` (đồng bộ giữa các máy của cùng tài khoản)
 * và cache AsyncStorage để bật/tắt tức thì, kể cả khi offline.
 */

const cacheKey = (uid: string) => `web_pref_${uid}`;
const dbPath = (uid: string) => `users/${uid}/prefs/webSearch`;

export async function loadWebSearchPref(uid?: string): Promise<boolean> {
  const id = uid || auth.currentUser?.uid;
  if (!id) return false;

  try {
    const raw = await AsyncStorage.getItem(cacheKey(id));
    if (raw === '1') return true;
    if (raw === '0') return false;
  } catch {
    // chưa có cache
  }

  try {
    const snap = await get(ref(db, dbPath(id)));
    if (snap.exists()) return !!snap.val();
  } catch {
    // rules chặn hoặc offline
  }

  return false;
}

export async function saveWebSearchPref(value: boolean, uid?: string): Promise<void> {
  const id = uid || auth.currentUser?.uid;
  if (!id) return;

  try {
    await AsyncStorage.setItem(cacheKey(id), value ? '1' : '0');
  } catch {
    // bỏ qua
  }

  try {
    await set(ref(db, dbPath(id)), value);
  } catch {
    // rules chặn -> vẫn dùng được trên máy này
  }
}