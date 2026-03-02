import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

export interface SessionResponse {
  access_token: string;
  refresh_token: string;
  expires_at?: number;
  expires_in?: number;
  token_type: string;
  user: { id: string; email?: string };
}

@Injectable()
export class AuthService {
  private supabase: SupabaseClient | null = null;

  constructor(private readonly configService: ConfigService) {
    const url = this.configService.get<string>('SUPABASE_URL');
    const anonKey = this.configService.get<string>('SUPABASE_ANON_KEY');
    if (url && anonKey) {
      this.supabase = createClient(url, anonKey);
    }
  }

  /**
   * Exchange refresh_token for new session (access_token + refresh_token) via Supabase Auth API.
   */
  async refreshSession(refreshToken: string): Promise<SessionResponse> {
    const url = this.configService.get<string>('SUPABASE_URL');
    const anonKey = this.configService.get<string>('SUPABASE_ANON_KEY');
    if (!url || !anonKey || !this.supabase) {
      throw new UnauthorizedException('Auth not configured');
    }

    const { data, error } = await this.supabase.auth.refreshSession({
      refresh_token: refreshToken,
    });

    if (error || !data.session) {
      throw new UnauthorizedException(error?.message ?? 'Invalid refresh token');
    }

    const { session } = data;
    return {
      access_token: session.access_token,
      refresh_token: session.refresh_token ?? refreshToken,
      expires_at: session.expires_at,
      expires_in: session.expires_in,
      token_type: 'bearer',
      user: {
        id: session.user?.id ?? '',
        email: session.user?.email ?? undefined,
      },
    };
  }

  /**
   * Sign in with email/password and return session (issue tokens).
   */
  async signInWithPassword(
    email: string,
    password: string,
  ): Promise<SessionResponse> {
    if (!this.supabase) {
      throw new UnauthorizedException('Auth not configured');
    }

    const { data, error } = await this.supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data.session) {
      throw new UnauthorizedException(error?.message ?? 'Invalid credentials');
    }

    const { session } = data;
    return {
      access_token: session.access_token,
      refresh_token: session.refresh_token ?? '',
      expires_at: session.expires_at,
      expires_in: session.expires_in,
      token_type: 'bearer',
      user: {
        id: session.user?.id ?? '',
        email: session.user?.email ?? undefined,
      },
    };
  }
}
