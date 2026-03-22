import { createSecretKey } from 'node:crypto';
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import { createRemoteJWKSet, jwtVerify, JWTPayload } from 'jose';

/** Paths that do not require Supabase JWT (skip verification). */
function isPublicPath(path: string, isProd: boolean): boolean {
  const p = path.startsWith('/') ? path : `/${path}`;
  if (p.startsWith('/internal')) return true;
  if (p === '/email/webhook') return true;
  if (!isProd && p.startsWith('/api')) return true;
  if (p === '/openapi.json' || p.endsWith('/openapi.json')) return true;
  return false;
}

export interface SupabaseJwtPayload extends JWTPayload {
  sub: string;
  email?: string;
  role?: string;
}

@Injectable()
export class SupabaseAuthGuard implements CanActivate {
  constructor(private readonly configService: ConfigService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const path = request.path ?? request.url?.split('?')[0] ?? '';
    const isProd = this.configService.get<string>('NODE_ENV') === 'production';

    if (isPublicPath(path, isProd)) {
      return true;
    }

    const authHeader = request.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing or invalid Authorization header');
    }

    const token = authHeader.slice(7);
    const supabaseUrl = this.configService.get<string>('SUPABASE_URL');
    const jwtSecret = this.configService.get<string>('SUPABASE_JWT_SECRET');

    try {
      let payload: JWTPayload;

      if (jwtSecret) {
        const secret = createSecretKey(Buffer.from(jwtSecret, 'utf8'));
        const { payload: p } = await jwtVerify(token, secret, {
          issuer: supabaseUrl
            ? `${supabaseUrl.replace(/\/$/, '')}/auth/v1`
            : undefined,
          algorithms: ['HS256'],
        });
        payload = p;
      } else if (supabaseUrl) {
        const jwksUrl = `${supabaseUrl.replace(/\/$/, '')}/auth/v1/.well-known/jwks.json`;
        const JWKS = createRemoteJWKSet(new URL(jwksUrl));
        const { payload: p } = await jwtVerify(token, JWKS);
        payload = p;
      } else {
        throw new UnauthorizedException('Auth not configured');
      }

      (request as Request & { user: SupabaseJwtPayload }).user =
        payload as SupabaseJwtPayload;
      return true;
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }
  }
}
