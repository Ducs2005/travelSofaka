import { IAuthRepository } from '@/domain/repositories/auth_repository';
import { UserProfile } from '@/domain/entities/user';

export class RequestPasswordResetUseCase {
  constructor(private readonly repository: Pick<IAuthRepository, 'requestPasswordReset'>) {}

  async execute(input: string): Promise<void> {
    const email = input.trim();
    const invalidEmail = 'Vui lòng nhập địa chỉ email hợp lệ.';
    if (!/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(email)) {
      throw new Error(invalidEmail);
    }
    try {
      await this.repository.requestPasswordReset(email);
    } catch (error) {
      const code = (error as { code?: string } | null)?.code;
      // Không tiết lộ tài khoản có tồn tại hay không.
      if (code === 'auth/user-not-found' || code === 'auth/user-disabled') return;
      if (code === 'auth/invalid-email') throw new Error(invalidEmail);
      if (code === 'auth/network-request-failed') {
        throw new Error('Không thể kết nối. Kiểm tra mạng rồi thử lại.');
      }
      if (code === 'auth/too-many-requests') {
        throw new Error('Có quá nhiều yêu cầu. Vui lòng thử lại sau.');
      }
      throw new Error('Không thể gửi yêu cầu. Vui lòng thử lại sau.');
    }
  }
}

export class LoginWithEmailUseCase {
  constructor(private readonly authRepository: IAuthRepository) {}

  async execute(email: string, pass: string): Promise<UserProfile> {
    if (!email || !pass) {
      throw new Error('Email và mật khẩu không được để trống.');
    }
    return this.authRepository.loginWithEmail(email, pass);
  }
}

export class RegisterWithEmailUseCase {
  constructor(private readonly authRepository: IAuthRepository) {}

  async execute(email: string, pass: string, name: string): Promise<UserProfile> {
    if (!email || !pass || !name) {
      throw new Error('Họ tên, email và mật khẩu là bắt buộc.');
    }
    return this.authRepository.registerWithEmail(email, pass, name);
  }
}
