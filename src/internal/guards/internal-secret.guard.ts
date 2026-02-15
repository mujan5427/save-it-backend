import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';

@Injectable()
export class InternalSecretGuard implements CanActivate {
  constructor(private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const secret = request.headers['x-internal-secret'];
    const expected = this.configService.get<string>('INTERNAL_SECRET');

    if (!expected) {
      throw new ForbiddenException('Internal secret not configured');
    }

    if (!secret || secret !== expected) {
      throw new ForbiddenException();
    }

    return true;
  }
}
