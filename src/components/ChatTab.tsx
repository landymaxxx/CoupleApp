// @ts-nocheck
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { onValue, push, ref, remove } from 'firebase/database';

import { auth, db } from '../../firebase';
import { useTheme } from '../context/ThemeContext';
import { useUI } from '../context/UIContext';
import {
  AIConfig,
  askAI,
  askAIWithWeb,
  isConfigReady,
  loadAIConfig,
  subscribeAIConfig,
  toChatTurns,
} from '../lib/ai';
import { loadWebSearchPref, saveWebSearchPref } from '../lib/prefs';
import { colors, fontSize, radius, spacing } from '../theme/tokens';
import { Avatar, Card, EmptyState, IconButton, ScreenHeader, TogglePill } from './ui/kit';
import { Markdown } from './Markdown';
import AISettingsModal from './AISettingsModal';
import { UserItem } from './SearchUsersModal';

interface Message {
  id: string;
  text: string;
  createdAt: number;
  senderId?: string;
  isBot?: boolean;
}

interface ChatRoom {
  id: string;
  name: string;
  isBot?: boolean;
  pfp?: string;
}

interface ChatTabProps {
  targetUser?: UserItem | null;
  onClearTarget?: () => void;
  onToggleDetail?: (isDetail: boolean) => void;
}

export default function ChatTab({ targetUser, onClearTarget, onToggleDetail }: ChatTabProps) {
  const { bgColor } = useTheme();
  const uiContext = useUI();

  const setBottomBarHidden = uiContext?.setBottomBarHidden || uiContext?.setIsBottomBarHidden;
  const insets = useSafeAreaInsets();

  const [selectedRoom, setSelectedRoom] = useState<ChatRoom | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState('');
  const [chatList, setChatList] = useState<ChatRoom[]>([]);
  const [myPfp, setMyPfp] = useState<string | undefined>(undefined);
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);

  const [aiConfig, setAiConfig] = useState<AIConfig | null>(null);
  const [isBotTyping, setIsBotTyping] = useState(false);
  const [isBotSearching, setIsBotSearching] = useState(false);
  const [isSettingsVisible, setIsSettingsVisible] = useState(false);
  const [webEnabled, setWebEnabled] = useState(false);

  const flatListRef = useRef<FlatList>(null);
  const currentUser = auth.currentUser;

  useEffect(() => {
    const showSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      () => setIsKeyboardVisible(true)
    );
    const hideSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setIsKeyboardVisible(false)
    );
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    const isDetail = !!selectedRoom;
    if (setBottomBarHidden) setBottomBarHidden(isDetail);
    if (onToggleDetail) onToggleDetail(isDetail);
    return () => {
      if (setBottomBarHidden) setBottomBarHidden(false);
    };
  }, [selectedRoom, setBottomBarHidden, onToggleDetail]);

  // Cấu hình AI dùng chung + lắng nghe thay đổi realtime
  useEffect(() => {
    if (!currentUser) return;
    let alive = true;

    (async () => {
      try {
        const cfg = await loadAIConfig();
        if (alive) setAiConfig(cfg);
      } catch {
        // chưa cấu hình
      }
    })();

    const unsubscribe = subscribeAIConfig((cfg) => {
      if (alive && cfg) setAiConfig(cfg);
    });

    return () => {
      alive = false;
      unsubscribe();
    };
  }, [currentUser]);

  // Tuỳ chọn duyệt web riêng của từng tài khoản
  useEffect(() => {
    if (!currentUser) return;
    let alive = true;
    (async () => {
      const enabled = await loadWebSearchPref(currentUser.uid);
      if (alive) setWebEnabled(enabled);
    })();
    return () => {
      alive = false;
    };
  }, [currentUser]);

  const handleToggleWeb = (next: boolean) => {
    setWebEnabled(next);
    saveWebSearchPref(next, currentUser?.uid).catch(() => {});
  };

  useEffect(() => {
    if (!currentUser) return;
    const myUserRef = ref(db, `users/${currentUser.uid}`);
    const unsubscribeMyUser = onValue(myUserRef, (snapshot) => {
      if (snapshot.exists()) setMyPfp(snapshot.val().pfp);
    });
    return () => unsubscribeMyUser();
  }, [currentUser]);

  useEffect(() => {
    if (!currentUser) return;

    const botRoom: ChatRoom = {
      id: `bot_${currentUser.uid}`,
      name: 'Trợ lý AI 🤖',
      isBot: true,
    };

    const friendsRef = ref(db, `friends/${currentUser.uid}`);
    const usersRef = ref(db, 'users');

    const unsubscribeFriends = onValue(friendsRef, (friendsSnap) => {
      const friendsData = friendsSnap.val() || {};
      const friendIds = Object.keys(friendsData);

      onValue(usersRef, (usersSnap) => {
        const usersData = usersSnap.val() || {};
        const friendsList: ChatRoom[] = friendIds
          .filter((id) => usersData[id])
          .map((id) => ({
            id: [currentUser.uid, id].sort().join('_'),
            name: usersData[id].username || 'Người dùng',
            pfp: usersData[id].pfp,
          }));

        setChatList([botRoom, ...friendsList]);
      });
    });

    return () => unsubscribeFriends();
  }, [currentUser]);

  useEffect(() => {
    if (targetUser && currentUser) {
      setSelectedRoom({
        id: [currentUser.uid, targetUser.id].sort().join('_'),
        name: targetUser.username,
        pfp: targetUser.pfp,
      });
    }
  }, [targetUser, currentUser]);

  useEffect(() => {
    if (!selectedRoom) return;

    const roomRef = ref(db, `messages/${selectedRoom.id}`);
    const unsubscribe = onValue(roomRef, (snapshot) => {
      const data = snapshot.val();
      if (data) {
        const list: Message[] = Object.keys(data).map((key) => ({ id: key, ...data[key] }));
        list.sort((a, b) => a.createdAt - b.createdAt);
        setMessages(list);
      } else {
        setMessages([]);
      }
    });

    return () => unsubscribe();
  }, [selectedRoom]);

  const formatTime = (timestamp: number) => {
    if (!timestamp) return '';
    return new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const handleSendMessage = async () => {
    if (!inputText.trim() || !selectedRoom || !currentUser) return;
    const roomRef = ref(db, `messages/${selectedRoom.id}`);
    const textToSend = inputText.trim();
    const isBotRoom = !!selectedRoom.isBot;

    setInputText('');

    push(roomRef, { text: textToSend, createdAt: Date.now(), senderId: currentUser.uid });

    if (!isBotRoom) return;

    if (!isConfigReady(aiConfig)) {
      Alert.alert(
        'Chưa có cấu hình AI',
        'Cấu hình AI dùng chung chưa được thiết lập.\n\nNhờ tài khoản Landy mở ⚙️ → nhập Base URL, API key, Model → bấm 💾 Lưu.',
        [
          { text: 'Đóng', style: 'cancel' },
          { text: 'Mở cấu hình', onPress: () => setIsSettingsVisible(true) },
        ]
      );
      return;
    }

    const history = toChatTurns([...messages, { text: textToSend, isBot: false }]);
    const cfg = { ...(aiConfig as AIConfig), webEnabled };

    setIsBotTyping(true);
    try {
      let reply: string;
      if (webEnabled) {
        setIsBotSearching(true);
        const answer = await askAIWithWeb(history, cfg, textToSend);
        reply = answer.reply;
      } else {
        reply = await askAI(history, cfg);
      }

      push(roomRef, { text: reply, createdAt: Date.now(), senderId: 'bot_id', isBot: true });
    } catch (error: any) {
      push(roomRef, {
        text: `⚠️ ${error?.message ?? 'Không gọi được AI.'}`,
        createdAt: Date.now(),
        senderId: 'bot_id',
        isBot: true,
      });
    } finally {
      setIsBotSearching(false);
      setIsBotTyping(false);
    }
  };

  const handleClearHistory = () => {
    if (!selectedRoom) return;

    Alert.alert(
      'Xoá cuộc trò chuyện',
      `Xoá toàn bộ tin nhắn với ${selectedRoom.name}?`,
      [
        { text: 'Huỷ', style: 'cancel' },
        {
          text: 'Xoá sạch',
          style: 'destructive',
          onPress: async () => {
            try {
              await remove(ref(db, `messages/${selectedRoom.id}`));
            } catch (error: any) {
              Alert.alert('Lỗi', error.message);
            }
          },
        },
      ]
    );
  };

  const handleBack = () => {
    setSelectedRoom(null);
    if (setBottomBarHidden) setBottomBarHidden(false);
    if (onClearTarget) onClearTarget();
    if (onToggleDetail) onToggleDetail(false);
  };

  /* ----------------------------- Danh sách ----------------------------- */

  if (!selectedRoom) {
    return (
      <View style={[styles.container, { backgroundColor: bgColor }]}>
        <FlatList
          data={chatList}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{
            padding: spacing.md,
            paddingBottom: insets.bottom + spacing.xxl,
          }}
          ListHeaderComponent={<Text style={styles.listHeading}>Hộp thư của bạn</Text>}
          ListEmptyComponent={<EmptyState icon="💬" title="Chưa có cuộc trò chuyện" />}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => setSelectedRoom(item)}
              style={({ pressed }) => [styles.roomCard, pressed && { opacity: 0.85 }]}
            >
              <Avatar
                uri={item.isBot ? null : item.pfp}
                name={item.name}
                emoji={item.isBot ? '🤖' : undefined}
                size={46}
              />
              <View style={styles.roomInfo}>
                <Text style={styles.roomName} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={styles.roomSub} numberOfLines={1}>
                  {item.isBot
                    ? webEnabled
                      ? 'AI · đang bật duyệt web 🌐'
                      : 'AI · chạm để trò chuyện'
                    : 'Chạm để trò chuyện'}
                </Text>
              </View>
              <Text style={styles.roomChevron}>›</Text>
            </Pressable>
          )}
        />
      </View>
    );
  }

  /* --------------------------- Phòng chat ----------------------------- */

  const androidOffset = insets.top + 60;

  return (
    <View style={[styles.container, { backgroundColor: bgColor }]}>
      <ScreenHeader
        onBack={handleBack}
        title={selectedRoom.name}
        subtitle={
          selectedRoom.isBot
            ? webEnabled
              ? 'Đang duyệt web 🌐'
              : 'Không duyệt web'
            : undefined
        }
        right={
          <>
            {selectedRoom.isBot ? (
              <IconButton
                icon="⚙️"
                onPress={() => setIsSettingsVisible(true)}
                accessibilityLabel="Cấu hình AI"
              />
            ) : null}
            <IconButton
              icon="🗑️"
              onPress={handleClearHistory}
              accessibilityLabel="Xoá lịch sử"
              style={{ marginLeft: spacing.xs }}
            />
          </>
        }
      />

      {selectedRoom.isBot ? (
        <View style={styles.toolbar}>
          <TogglePill
            icon="🌐"
            label="Đang duyệt web"
            offLabel="Duyệt web"
            value={webEnabled}
            onValueChange={handleToggleWeb}
          />
          <Text style={styles.toolbarHint} numberOfLines={2}>
            {webEnabled
              ? 'Bot sẽ tra cứu internet rồi trả lời kèm nguồn'
              : 'Chỉ trả lời bằng kiến thức sẵn có của model'}
          </Text>
        </View>
      ) : null}

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : androidOffset}
      >
        <FlatList
          ref={flatListRef}
          data={messages}
          keyExtractor={(item) => item.id}
          style={styles.flex}
          contentContainerStyle={styles.messageList}
          onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
          onLayout={() => flatListRef.current?.scrollToEnd({ animated: true })}
          ListFooterComponent={
            isBotTyping && selectedRoom.isBot ? (
              <View style={[styles.messageRow, styles.rowOther]}>
                <Avatar emoji="🤖" size={28} />
                <View style={[styles.bubble, styles.bubbleOther, { marginLeft: spacing.sm }]}>
                  <Text style={styles.typingText}>
                    {isBotSearching ? '🌐 đang tra cứu web…' : 'đang nhập…'}
                  </Text>
                </View>
              </View>
            ) : null
          }
          renderItem={({ item }) => {
            const isMe = item.senderId === currentUser?.uid;
            return (
              <View style={[styles.messageRow, isMe ? styles.rowMe : styles.rowOther]}>
                {!isMe ? (
                  <Avatar
                    uri={selectedRoom.isBot ? null : selectedRoom.pfp}
                    name={selectedRoom.name}
                    emoji={selectedRoom.isBot ? '🤖' : undefined}
                    size={28}
                  />
                ) : null}

                <View style={styles.bubbleWrap}>
                  <View style={[styles.bubble, isMe ? styles.bubbleMe : styles.bubbleOther]}>
                    <Markdown color={isMe ? colors.textInverse : colors.text}>
                      {item.text}
                    </Markdown>
                  </View>
                  <Text style={[styles.timeText, isMe ? styles.timeMe : styles.timeOther]}>
                    {formatTime(item.createdAt)}
                  </Text>
                </View>

                {isMe ? <Avatar uri={myPfp} name={currentUser?.displayName || 'Tôi'} size={28} /> : null}
              </View>
            );
          }}
        />

        <View
          style={[
            styles.inputBar,
            { paddingBottom: isKeyboardVisible ? spacing.sm : Math.max(insets.bottom, spacing.md) },
          ]}
        >
          <TextInput
            style={styles.input}
            placeholder="Nhập tin nhắn..."
            placeholderTextColor={colors.textFaint}
            value={inputText}
            onChangeText={setInputText}
            multiline
          />
          <Pressable
            onPress={handleSendMessage}
            disabled={!inputText.trim()}
            style={({ pressed }) => [
              styles.sendBtn,
              pressed && { opacity: 0.8 },
              !inputText.trim() && { opacity: 0.45 },
            ]}
          >
            <Text style={styles.sendIcon}>➤</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>

      <AISettingsModal
        visible={isSettingsVisible}
        onClose={() => setIsSettingsVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },

  listHeading: {
    fontSize: fontSize.lg,
    fontWeight: '800',
    color: colors.text,
    marginBottom: spacing.md,
    marginTop: spacing.xs,
  },
  roomCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    marginBottom: spacing.sm,
  },
  roomInfo: { flex: 1, marginLeft: spacing.md },
  roomName: { fontSize: fontSize.base, fontWeight: '700', color: colors.text },
  roomSub: { fontSize: fontSize.sm, color: colors.textMuted, marginTop: 2 },
  roomChevron: { fontSize: 20, color: colors.textFaint, marginLeft: spacing.xs },

  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  toolbarHint: {
    flex: 1,
    marginLeft: spacing.sm,
    fontSize: fontSize.xs,
    color: colors.textFaint,
    lineHeight: 15,
  },

  messageList: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  messageRow: { flexDirection: 'row', alignItems: 'flex-end', marginBottom: spacing.sm },
  rowMe: { justifyContent: 'flex-end' },
  rowOther: { justifyContent: 'flex-start' },
  bubbleWrap: { maxWidth: '76%', marginHorizontal: spacing.sm },
  bubble: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.lg },
  bubbleMe: { backgroundColor: colors.brand, borderBottomRightRadius: 4 },
  bubbleOther: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderBottomLeftRadius: 4,
  },
  timeText: { fontSize: 9, color: colors.textFaint, marginTop: 3 },
  timeMe: { textAlign: 'right' },
  timeOther: { textAlign: 'left' },
  typingText: { color: colors.textMuted, fontSize: fontSize.md, fontStyle: 'italic' },

  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  input: {
    flex: 1,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.xl,
    paddingHorizontal: spacing.md,
    paddingTop: 9,
    paddingBottom: 9,
    minHeight: 40,
    maxHeight: 110,
    fontSize: fontSize.base,
    color: colors.text,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: spacing.sm,
  },
  sendIcon: { color: colors.textInverse, fontSize: 17, marginLeft: 2 },
});


