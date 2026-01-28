import jwt, { SignOptions } from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { User, TokenPayload, AuthorizationCode } from '../types';

const JWT_SECRET = process.env.JWT_SECRET || 'your-super-secret-key-change-in-production';

// Parse expiration time to seconds
function parseExpiresIn(value: string): number {
  const match = value.match(/^(\d+)([smhd])$/);
  if (!match) return 3600; // default 1 hour
  const num = parseInt(match[1], 10);
  const unit = match[2];
  switch (unit) {
    case 's': return num;
    case 'm': return num * 60;
    case 'h': return num * 3600;
    case 'd': return num * 86400;
    default: return 3600;
  }
}

const JWT_EXPIRES_IN = parseExpiresIn(process.env.JWT_EXPIRES_IN || '1h');
const REFRESH_TOKEN_EXPIRES_IN = parseExpiresIn(process.env.REFRESH_TOKEN_EXPIRES_IN || '7d');

// In-memory store for authorization codes (use Redis/DynamoDB in production)
const authorizationCodes: Map<string, AuthorizationCode> = new Map();

export function generateAuthorizationCode(
  clientId: string,
  userId: string,
  tenant: string,
  redirectUri: string,
  scope?: string
): string {
  const code = uuidv4();
  const authCode: AuthorizationCode = {
    code,
    clientId,
    userId,
    tenant,
    redirectUri,
    expiresAt: Date.now() + 10 * 60 * 1000, // 10 minutes
    scope,
  };
  authorizationCodes.set(code, authCode);
  return code;
}

export function validateAuthorizationCode(
  code: string,
  clientId: string,
  redirectUri: string
): AuthorizationCode | null {
  const authCode = authorizationCodes.get(code);

  if (!authCode) {
    return null;
  }

  if (authCode.expiresAt < Date.now()) {
    authorizationCodes.delete(code);
    return null;
  }

  if (authCode.clientId !== clientId || authCode.redirectUri !== redirectUri) {
    return null;
  }

  // Delete the code after use (one-time use)
  authorizationCodes.delete(code);
  return authCode;
}

export function generateAccessToken(user: User): string {
  const payload: TokenPayload = {
    sub: user.id,
    email: user.email,
    tenant: user.tenant,
    role: user.role,
    firstName: user.firstName,
    lastName: user.lastName,
    username: user.username,
  };

  return jwt.sign(payload, JWT_SECRET, {
    expiresIn: JWT_EXPIRES_IN,
    issuer: 'oauth-server',
    audience: 'superset',
  });
}

export function generateRefreshToken(user: User): string {
  const payload = {
    sub: user.id,
    tenant: user.tenant,
    type: 'refresh',
  };

  return jwt.sign(payload, JWT_SECRET, {
    expiresIn: REFRESH_TOKEN_EXPIRES_IN,
    issuer: 'oauth-server',
  });
}

export function verifyAccessToken(token: string): TokenPayload | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET, {
      issuer: 'oauth-server',
      audience: 'superset',
    }) as TokenPayload;
    return decoded;
  } catch {
    return null;
  }
}

export function verifyRefreshToken(token: string): { sub: string; tenant: string } | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET, {
      issuer: 'oauth-server',
    }) as { sub: string; tenant: string; type: string };

    if (decoded.type !== 'refresh') {
      return null;
    }

    return { sub: decoded.sub, tenant: decoded.tenant };
  } catch {
    return null;
  }
}

export function generateIdToken(user: User, clientId: string): string {
  const payload = {
    sub: user.id,
    email: user.email,
    tenant: user.tenant,
    role: user.role,
    name: `${user.firstName} ${user.lastName}`,
    given_name: user.firstName,
    family_name: user.lastName,
    preferred_username: user.username,
    aud: clientId,
  };

  return jwt.sign(payload, JWT_SECRET, {
    expiresIn: JWT_EXPIRES_IN,
    issuer: 'oauth-server',
  });
}
