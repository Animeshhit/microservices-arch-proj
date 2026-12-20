import jwt, { type SignOptions } from 'jsonwebtoken';
import { verifyJwtToken } from '@app/core/middleware';
import type { AuthTokenPayload, AuthUser } from './types.js';

export interface JwtConfig {
  secret: string;
  expiresIn: string;
}

export function signAccessToken(user: AuthUser, config: JwtConfig): string {
  const payload: AuthTokenPayload = {
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  };

  return jwt.sign(payload, config.secret, {
    expiresIn: config.expiresIn as SignOptions['expiresIn'],
    algorithm: 'HS256',
  });
}

export function verifyAccessToken(token: string, secret: string): AuthTokenPayload {
  const claims = verifyJwtToken(token, secret);
  return {
    sub: claims.sub,
    email: claims.email,
    name: claims.name,
    role: claims.role as AuthTokenPayload['role'],
  };
}
