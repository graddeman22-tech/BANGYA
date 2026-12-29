import { env } from '../config/env.js';

export interface OtpDeliveryResult {
  delivered: boolean;
  provider: string;
}

export interface OtpProvider {
  sendOtp(phone: string, code: string, purpose: string): Promise<OtpDeliveryResult>;
}

class ConsoleOtpProvider implements OtpProvider {
  async sendOtp(phone: string, code: string, purpose: string): Promise<OtpDeliveryResult> {
    if (env.NODE_ENV !== 'production') {
      // Safe server-side log strictly for local development — never returned in HTTP body.
      console.log(`[BANGYA OTP] provider=console purpose=${purpose} phone=${phone} code=${code}`);
    }
    return { delivered: true, provider: 'console' };
  }
}

class UnconfiguredSmsProvider implements OtpProvider {
  constructor(private readonly name: string) {}
  async sendOtp(): Promise<OtpDeliveryResult> {
    throw new Error(`SMS provider "${this.name}" requires API credentials in .env`);
  }
}

export function getOtpProvider(): OtpProvider {
  switch (env.OTP_PROVIDER) {
    case 'msg91':
      return new UnconfiguredSmsProvider('msg91');
    case 'twilio':
      return new UnconfiguredSmsProvider('twilio');
    default:
      return new ConsoleOtpProvider();
  }
}
