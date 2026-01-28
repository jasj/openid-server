import * as fs from 'fs';
import * as path from 'path';
import { User, Client, UsersConfig } from '../types';

const configPath = path.join(__dirname, '../../users.json');

export function loadConfig(): UsersConfig {
  const data = fs.readFileSync(configPath, 'utf-8');
  return JSON.parse(data) as UsersConfig;
}

export function findUser(username: string, tenant: string): User | undefined {
  const config = loadConfig();
  return config.users.find(
    (u) => u.username === username && u.tenant === tenant
  );
}

export function findUserById(userId: string): User | undefined {
  const config = loadConfig();
  return config.users.find((u) => u.id === userId);
}

export function validatePassword(user: User, password: string): boolean {
  return user.password === password;
}

export function findClient(clientId: string): Client | undefined {
  const config = loadConfig();
  return config.clients.find((c) => c.client_id === clientId);
}

export function validateClientSecret(client: Client, secret: string): boolean {
  return client.client_secret === secret;
}

export function isValidRedirectUri(client: Client, redirectUri: string): boolean {
  return client.redirect_uris.includes(redirectUri);
}

export function isTenantAllowed(client: Client, tenant: string): boolean {
  return client.allowed_tenants.includes(tenant);
}
