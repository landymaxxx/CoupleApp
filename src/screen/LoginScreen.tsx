import { signInWithEmailAndPassword } from 'firebase/auth';
import { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { auth } from '../../firebase';
import { AppButton, Card, TextField } from '../components/ui/kit';
import { colors, fontSize, radius, shadows, spacing } from '../theme/tokens';

export default function LoginScreen({ onSwitch }: any) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    if (!username.trim() || !password) {
      Alert.alert('Thiếu thông tin', 'Nhập tên đăng nhập và mật khẩu nhé.');
      return;
    }
    if (loading) return;

    setLoading(true);
    try {
      const fakeEmail = `${username.trim().toLowerCase()}@app.com`;
      await signInWithEmailAndPassword(auth, fakeEmail, password);
    } catch {
      Alert.alert('Đăng nhập thất bại', 'Sai tài khoản hoặc mật khẩu.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = () => {
    Alert.alert(
      'Quên mật khẩu',
      'Tài khoản dùng email nội bộ nên không tự gửi email khôi phục được.\n\n' +
        'Hãy nhắn cho Landy tên đăng nhập của bạn. Landy sẽ cấp lại mật khẩu mới trong vài giây.',
      [{ text: 'Đã hiểu' }]
    );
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
          <View style={styles.brandWrap}>
            <View style={styles.logoBubble}>
              <Text style={styles.logoEmoji}>💌</Text>
            </View>
            <Text style={styles.brandTitle}>Landy &amp; Panda</Text>
            <Text style={styles.brandSub}>Nơi hai đứa mình trò chuyện mỗi ngày</Text>
          </View>

          <Card style={styles.card}>
            <Text style={styles.cardTitle}>Đăng nhập</Text>
            <Text style={styles.cardSub}>Chào mừng bạn quay lại 👋</Text>

            <View style={{ height: spacing.lg }} />

            <TextField
              label="Tên đăng nhập"
              placeholder="vd: landy"
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
              autoCorrect={false}
              leftIcon="👤"
            />

            <TextField
              label="Mật khẩu"
              placeholder="••••••••"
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
              title="Đăng nhập"
              onPress={handleLogin}
              loading={loading}
              fullWidth
              style={{ marginTop: spacing.sm }}
            />

            <Text style={styles.forgot} onPress={handleForgotPassword}>
              Quên mật khẩu?
            </Text>
          </Card>

          <View style={styles.switchRow}>
            <Text style={styles.switchText}>Chưa có tài khoản?</Text>
            <Text style={styles.switchLink} onPress={onSwitch}>
              Đăng ký ngay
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
  brandWrap: { alignItems: 'center', marginBottom: spacing.xl },
  logoBubble: {
    width: 74,
    height: 74,
    borderRadius: 37,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
    ...shadows.card,
  },
  logoEmoji: { fontSize: 34 },
  brandTitle: {
    fontSize: fontSize.xxl,
    fontWeight: '800',
    color: colors.text,
    letterSpacing: -0.4,
  },
  brandSub: { fontSize: fontSize.md, color: colors.textMuted, marginTop: 4 },
  card: { borderRadius: radius.xl },
  cardTitle: { fontSize: fontSize.xl, fontWeight: '800', color: colors.text },
  cardSub: { fontSize: fontSize.md, color: colors.textMuted, marginTop: 3 },
  eye: { fontSize: 17, paddingHorizontal: spacing.xs },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: spacing.lg,
  },
  forgot: {
    marginTop: spacing.md,
    alignSelf: 'center',
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.brand,
  },
  switchText: { fontSize: fontSize.md, color: colors.textMuted, marginRight: spacing.xs },
  switchLink: { fontSize: fontSize.md, fontWeight: '700', color: colors.brand },
});