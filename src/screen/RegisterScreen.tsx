import * as ImagePicker from 'expo-image-picker';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { ref, set } from 'firebase/database';
import { useState } from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { auth, db } from '../../firebase';
import { AppButton, Card, TextField } from '../components/ui/kit';
import { colors, fontSize, radius, shadows, spacing } from '../theme/tokens';

export default function RegisterScreen({ onSwitch }: any) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [image, setImage] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: 'images' as any,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.2,
      base64: true,
    });

    if (!result.canceled && result.assets[0].base64) {
      setImage(`data:image/jpeg;base64,${result.assets[0].base64}`);
    }
  };

  const handleRegister = async () => {
    if (!username.trim() || !password || !image) {
      Alert.alert('Thiếu thông tin', 'Hãy nhập tên, mật khẩu và chọn ảnh đại diện!');
      return;
    }
    if (loading) return;

    setLoading(true);
    try {
      const fakeEmail = `${username.trim().toLowerCase()}@app.com`;
      const userCredential = await createUserWithEmailAndPassword(auth, fakeEmail, password);

      await set(ref(db, `users/${userCredential.user.uid}`), {
        username: username,
        pfp: image,
        createdAt: Date.now(),
      });
    } catch (error: any) {
      Alert.alert('Đăng ký thất bại', error?.message ?? 'Có lỗi xảy ra.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={styles.safe}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Card style={styles.card}>
            <Text style={styles.cardTitle}>Tạo tài khoản</Text>
            <Text style={styles.cardSub}>Chỉ mất 10 giây thôi 💫</Text>

            <Pressable onPress={pickImage} style={styles.avatarWrap}>
              {image ? (
                <Image source={{ uri: image }} style={styles.avatar} />
              ) : (
                <View style={styles.avatarEmpty}>
                  <Text style={styles.avatarEmoji}>📷</Text>
                  <Text style={styles.avatarHint}>Chọn ảnh</Text>
                </View>
              )}
              <View style={styles.avatarBadge}>
                <Text style={styles.avatarBadgeText}>＋</Text>
              </View>
            </Pressable>

            <View style={{ height: spacing.lg }} />

            <TextField
              label="Tên đăng nhập"
              placeholder="vd: panda"
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
              autoCorrect={false}
              leftIcon="👤"
            />

            <TextField
              label="Mật khẩu"
              placeholder="Ít nhất 6 ký tự"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              leftIcon="🔒"
              rightElement={
                <Text style={styles.eye} onPress={() => setShowPassword((v) => !v)}>
                  {showPassword ? '🙈' : '👁️'}
                </Text>
              }
            />

            <AppButton
              title="Tạo tài khoản"
              onPress={handleRegister}
              loading={loading}
              fullWidth
              style={{ marginTop: spacing.sm }}
            />
          </Card>

          <View style={styles.switchRow}>
            <Text style={styles.switchText}>Đã có tài khoản?</Text>
            <Text style={styles.switchLink} onPress={onSwitch}>
              Đăng nhập
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xxl,
  },
  card: { borderRadius: radius.xl },
  cardTitle: { fontSize: fontSize.xl, fontWeight: '800', color: colors.text },
  cardSub: { fontSize: fontSize.md, color: colors.textMuted, marginTop: 3 },

  avatarWrap: { alignSelf: 'center', marginTop: spacing.lg },
  avatar: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 3,
    borderColor: colors.brandSoft,
  },
  avatarEmpty: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarEmoji: { fontSize: 24 },
  avatarHint: { fontSize: fontSize.xs, color: colors.textFaint, marginTop: 2 },
  avatarBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.surface,
    ...shadows.card,
  },
  avatarBadgeText: { color: colors.textInverse, fontWeight: '800', fontSize: 14 },

  eye: { fontSize: 17, paddingHorizontal: spacing.xs },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: spacing.lg,
  },
  switchText: { fontSize: fontSize.md, color: colors.textMuted, marginRight: spacing.xs },
  switchLink: { fontSize: fontSize.md, fontWeight: '700', color: colors.brand },
});
