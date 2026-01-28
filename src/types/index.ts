export interface User {
  id: string;
  username: string;
  password: string;
  email: string;
  tenant: string;
  role: string;
  firstName: string;
  lastName: string;
}

export interface Client {
  client_id: string;
  client_secret: string;
  redirect_uris: string[];
  allowed_tenants: string[];
}

export interface UsersConfig {
  users: User[];
  clients: Client[];
}

export interface AuthorizationCode {
  code: string;
  clientId: string;
  userId: string;
  tenant: string;
  redirectUri: string;
  expiresAt: number;
  scope?: string;
}

export interface TokenPayload {
  sub: string;
  email: string;
  tenant: string;
  role: string;
  firstName: string;
  lastName: string;
  username: string;
  iat?: number;
  exp?: number;
}

export interface RefreshTokenPayload {
  sub: string;
  tenant: string;
  type: 'refresh';
}
