import { displayError } from '@/core/utils/display';
import React, { useState } from 'react';
import { View, Text, StyleSheet, Image, ActivityIndicator, Platform, TouchableOpacity, TurboModuleRegistry } from 'react-native';
import { palette, typography, radii, spacing } from '@/core/theme';
import { Button, Card, Input, Badge, AppLogo } from '@/presentation/components/common';
import { useAppNavigation } from '@/presentation/navigation/NavigationContext';
import { useAuthStore } from '@/presentation/stores/authStore';
import { AuthRepositoryImpl } from '@/data/repositories/AuthRepositoryImpl';
import { RequestPasswordResetUseCase } from '@/domain/usecases/auth/AuthUseCases';

const authRepo = new AuthRepositoryImpl();
const resetPassword = new RequestPasswordResetUseCase(authRepo);

function googleLoginError(error: unknown): string {
  switch ((error as { code?: string } | null)?.code) {
    case 'auth/google-native-unavailable':
      return 'Đăng nhập Google cần bản build của TravelSofaka có tích hợp Google Sign-In.';
    case 'auth/google-client-id-missing':
    case 'auth/unauthorized-domain':
    case 'auth/operation-not-allowed':
    case '10': // Google Play services DEVELOPER_ERROR
      return 'Cấu hình đăng nhập Google chưa hoàn tất.';
    case 'auth/popup-blocked':
      return 'Hãy cho phép cửa sổ bật lên rồi thử lại.';
    case 'auth/account-exists-with-different-credential':
      return 'Email này đã dùng phương thức đăng nhập khác. Hãy đăng nhập bằng phương thức đó.';
    case 'PLAY_SERVICES_NOT_AVAILABLE':
      return 'Vui lòng cài đặt hoặc cập nhật Dịch vụ Google Play rồi thử lại.';
    case 'auth/network-request-failed':
    case 'unavailable':
    case '7': // Google Play services NETWORK_ERROR
      return 'Kiểm tra kết nối mạng rồi thử lại.';
    default:
      return 'Không thể đăng nhập bằng Google. Vui lòng thử lại.';
  }
}

export const LoginScreen: React.FC = () => {
  const { navigate } = useAppNavigation();
  const { setUser, setLoading, setError, isLoading, error } = useAuthStore();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isRegisterMode, setIsRegisterMode] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [resetMode, setResetMode] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  const isExpoGoMissingGoogle =
    Platform.OS !== 'web' &&
    typeof TurboModuleRegistry?.get === 'function' &&
    !TurboModuleRegistry.get('RNGoogleSignin');

  const toggleReset = () => {
    if (useAuthStore.getState().isLoading) return;
    setResetMode(!resetMode);
    setResetSent(false);
    setPassword('');
    setError(null);
  };

  const handleReset = async () => {
    if (useAuthStore.getState().isLoading) return;
    setLoading(true);
    setError(null);
    try {
      await resetPassword.execute(email);
      setResetSent(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thể gửi yêu cầu.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async () => {
    if (useAuthStore.getState().isLoading) return;
    if (!email.trim() || !password.trim()) {
      setError('Vui lòng nhập email và mật khẩu');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const user = await authRepo.loginWithEmail(email.trim(), password);
      setUser(user);
      navigate('HOME');
    } catch (e: unknown) {
      setError(displayError(e, 'Đăng nhập thất bại'));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    if (useAuthStore.getState().isLoading) return;
    setError(null);
    setLoading(true);
    try {
      const user = await authRepo.loginWithGoogle();
      if (!user) return;
      setUser(user);
      navigate('HOME');
    } catch (e: unknown) {
      setError(googleLoginError(e));
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async () => {
    if (useAuthStore.getState().isLoading) return;
    if (!email.trim() || !password.trim() || !displayName.trim()) {
      setError('Vui lòng nhập đầy đủ thông tin');
      return;
    }
    if (password.length < 6) {
      setError('Mật khẩu phải ít nhất 6 ký tự');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const user = await authRepo.registerWithEmail(email.trim(), password, displayName.trim());
      setUser(user);
      navigate('HOME');
    } catch (e: unknown) {
      setError(displayError(e, 'Đăng ký thất bại'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* Hero Banner */}
      <View style={styles.heroWrapper}>
        <Image
          source={{ uri: 'https://images.unsplash.com/photo-1559592413-7cec4d0cae2b?w=800' }}
          style={styles.heroImage}
        />
        <View style={styles.heroOverlay}>
          <Badge label="DU LỊCH SINH VIÊN" variant="coral" style={{ marginBottom: 8 }} />
          <View style={styles.heroBrandRow}>
            <AppLogo size={42} />
            <View style={{ flex: 1 }}>
              <Text style={styles.heroTitle}>TravelSofaka</Text>
              <Text style={styles.heroSubtitle}>Cùng lên lịch, chia tiền và khám phá điểm đến mới.</Text>
            </View>
          </View>
        </View>
      </View>

      {/* Auth Card */}
      <Card style={styles.formCard}>
        {resetMode && (
          <Text accessibilityLiveRegion="polite" style={styles.resetInfo}>
            {resetSent
              ? 'Nếu email này có tài khoản, bạn sẽ nhận được liên kết đặt lại mật khẩu. Hãy kiểm tra cả thư rác.'
              : 'Nhập email đăng ký để nhận liên kết đặt lại mật khẩu.'}
          </Text>
        )}
        {isRegisterMode && (
          <Input
            label="Tên hiển thị"
            value={displayName}
            editable={!isLoading}
            onChangeText={setDisplayName}
            placeholder="Nguyễn Văn A"
            autoCapitalize="words"
          />
        )}

        <Input
          label="Email"
          value={email}
          editable={!isLoading}
          onChangeText={(value) => {
            setEmail(value);
            setResetSent(false);
            setError(null);
          }}
          placeholder="ban@sinhvien.edu.vn"
          keyboardType="email-address"
          autoCapitalize="none"
        />

        {!resetMode && (
          <Input
            label="Mật khẩu"
            value={password}
            editable={!isLoading}
            onChangeText={setPassword}
            placeholder={isRegisterMode ? 'Ít nhất 6 ký tự' : 'Nhập mật khẩu'}
            secureTextEntry={!showPassword}
            rightElement={
              <TouchableOpacity onPress={() => setShowPassword((prev) => !prev)} hitSlop={8}>
                <Text style={styles.togglePasswordText}>{showPassword ? 'Ẩn' : 'Hiện'}</Text>
              </TouchableOpacity>
            }
          />
        )}

        {/* Error message */}
        {error ? <Text style={styles.errorText}>{error}</Text> : null}

        {isLoading ? (
          <ActivityIndicator
            color={palette.teal[700]}
            size="large"
            style={{ marginTop: spacing.md }}
          />
        ) : resetSent ? null : (
          <Button
            title={resetMode ? 'Gửi liên kết đặt lại mật khẩu' : isRegisterMode ? 'Tạo tài khoản' : 'Đăng nhập'}
            variant="primary"
            onPress={resetMode ? handleReset : isRegisterMode ? handleRegister : handleLogin}
            style={{ marginTop: spacing.xs }}
          />
        )}

        {!isLoading && !isRegisterMode && (
          <Text accessibilityRole="button" style={styles.resetLink} onPress={toggleReset}>
            {resetMode ? 'Quay lại đăng nhập' : 'Quên mật khẩu?'}
          </Text>
        )}
        {!isLoading && !resetMode && (
          <>
            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>hoặc</Text>
              <View style={styles.dividerLine} />
            </View>
            <Button
              title={isRegisterMode ? 'Tiếp tục bằng Google' : 'Đăng nhập bằng Google'}
              variant="outline"
              icon={<Image source={require('../../../../assets/google-g.png')} style={styles.googleIcon} accessible={false} />}
              style={styles.googleButton}
              textStyle={styles.googleButtonText}
              onPress={handleGoogleLogin}
            />
            {isExpoGoMissingGoogle && (
              <Text style={styles.expoGoNote}>
                Lưu ý: Trên Expo Go hãy dùng Email/Mật khẩu; Google Sign-In hoạt động trên Web và bản APK/Dev Build.
              </Text>
            )}
          </>
        )}
        {!isLoading && !resetMode && (
          <Text style={styles.footerPrompt}>
            {isRegisterMode ? 'Đã có tài khoản? ' : 'Chưa có tài khoản? '}
            <Text
              style={styles.footerLink}
              onPress={() => {
                setIsRegisterMode((prev) => !prev);
                setError(null);
              }}
            >
              {isRegisterMode ? 'Đăng nhập' : 'Đăng ký ngay'}
            </Text>
          </Text>
        )}
      </Card>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: spacing.xl,
    paddingBottom: 24,
  },
  heroWrapper: {
    height: 220,
    borderRadius: radii['2xl'],
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: palette.teal[900],
  },
  heroImage: {
    width: '100%',
    height: '100%',
    opacity: 0.85,
  },
  heroOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: spacing.xl,
    backgroundColor: 'rgba(19, 78, 74, 0.78)',
  },
  heroBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  heroTitle: {
    fontSize: typography.fontSizes['2xl'],
    fontWeight: typography.fontWeights.extrabold,
    color: palette.common.white,
  },
  heroSubtitle: {
    fontSize: typography.fontSizes.xs,
    color: palette.teal[100],
    marginTop: 2,
  },
  formCard: {
    backgroundColor: palette.common.white,
  },
  errorText: {
    color: palette.coral[800],
    fontSize: typography.fontSizes.xs,
    marginTop: spacing.sm,
    textAlign: 'center',
  },
  resetInfo: {
    color: palette.slate[600],
    marginBottom: spacing.md,
  },
  resetLink: {
    color: palette.teal[700],
    textAlign: 'center',
    paddingVertical: spacing.md,
    fontWeight: typography.fontWeights.bold,
  },
  googleIcon: {
    width: 20,
    height: 20,
  },
  googleButton: {
    borderColor: '#747775',
  },
  googleButtonText: {
    color: '#1F1F1F',
    fontSize: typography.fontSizes.sm,
    fontWeight: typography.fontWeights.medium,
  },
  togglePasswordText: {
    color: palette.teal[700],
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.bold,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginVertical: spacing.sm,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: palette.slate[200],
  },
  dividerText: {
    fontSize: typography.fontSizes.xs,
    color: palette.slate[500],
  },
  expoGoNote: {
    fontSize: typography.fontSizes['2xs'],
    color: palette.slate[500],
    textAlign: 'center',
    marginTop: spacing.xs,
    lineHeight: 16,
  },
  footerPrompt: {
    textAlign: 'center',
    fontSize: typography.fontSizes.xs,
    color: palette.slate[500],
    marginTop: spacing.xl,
  },
  footerLink: {
    color: palette.coral[800],
    fontWeight: typography.fontWeights.bold,
  },
});
