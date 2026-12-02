import { useEffect } from 'react';
import { get, push, ref } from 'firebase/database';
import { onAuthStateChanged } from 'firebase/auth';

import { auth, db } from '../../firebase';

/**
 * Chỉ "gieo" tin nhắn chào mừng cho phòng AI riêng của mỗi tài khoản.
 *
 * Việc gọi AI được xử lý trong ChatTab (nơi người dùng thực sự gửi tin),
 * nên ở đây KHÔNG tự trả lời để tránh bot phản hồi trùng 2 lần.
 */
export function BotService() {
  useEffect(() => {
    let cancelled = false;

    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      if (!user || cancelled) return;

      const roomRef = ref(db, `messages/bot_${user.uid}`);

      (async () => {
        try {
          const snapshot = await get(roomRef);
          if (cancelled || snapshot.exists()) return;
          await push(roomRef, {
            text:
              'Chào bạn! Mình là trợ lý AI 🤖. Bấm ⚙️ ở góc phải để nhập Base URL, API key và Model ID, sau đó nhắn thử nhé!',
            createdAt: Date.now(),
            isBot: true,
          });
        } catch {
          // offline hoặc bị rules chặn -> bỏ qua
        }
      })();
    });

    return () => {
      cancelled = true;
      unsubscribeAuth();
    };
  }, []);

  return null;
}
