# OAuth Serverless Template

OAuth2/OpenID Connect server template using Serverless Framework 4 with TypeScript. Designed for multi-tenant authentication with Superset integration.

## Features

- OAuth2 Authorization Code Flow
- Multi-tenant support (tenant in URL path)
- JWT tokens with tenant information
- OpenID Connect compatible endpoints
- Serverless offline for local development

## Project Structure

```
oauthProject/
├── src/
│   ├── app.ts             # Express application
│   ├── handler.ts         # Lambda handler (serverless-http)
│   ├── routes/
│   │   ├── oauth.ts       # OAuth routes (authorize, token, userinfo, login)
│   │   └── well-known.ts  # JWKS endpoint
│   ├── types/
│   │   └── index.ts       # TypeScript interfaces
│   └── utils/
│       ├── users.ts       # User management
│       ├── tokens.ts      # JWT token utilities
│       └── login-page.ts  # Login page HTML template
├── users.json             # User/client configuration
├── serverless.yml         # Serverless configuration (monolithic)
├── tsconfig.json          # TypeScript config
└── package.json
```

## Architecture

This project uses a **monolithic** architecture with Express.js and `serverless-http`:

- **Single Lambda function** handles all routes
- **Express.js** provides familiar routing and middleware
- **serverless-http** wraps Express for Lambda compatibility
- Shared middleware for CORS, logging, and error handling

## Installation

```bash
cd oauthProject
npm install
```

## Running Locally

```bash
npm run dev
```

The server will start at `http://localhost:3000`

## Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/{tenant}/oauth/authorize` | GET | Authorization endpoint |
| `/{tenant}/oauth/token` | POST | Token endpoint |
| `/{tenant}/oauth/userinfo` | GET | UserInfo endpoint |
| `/{tenant}/login` | GET/POST | Login page |
| `/{tenant}/.well-known/openid-configuration` | GET | OpenID Discovery |
| `/.well-known/jwks.json` | GET | JWKS endpoint |

## Configuration

### users.json

Contains users and OAuth clients:

```json
{
  "users": [
    {
      "id": "user-001",
      "username": "admin",
      "password": "admin123",
      "email": "admin@tenant1.com",
      "tenant": "tenant1",
      "role": "Admin",
      "firstName": "Admin",
      "lastName": "User"
    }
  ],
  "clients": [
    {
      "client_id": "superset-client",
      "client_secret": "superset-secret-key",
      "redirect_uris": ["http://localhost:8088/oauth-authorized/custom-oauth"],
      "allowed_tenants": ["tenant1", "tenant2"]
    }
  ]
}
```

## JWT Token Payload

The access token includes:

```json
{
  "sub": "user-id",
  "email": "user@tenant.com",
  "tenant": "tenant1",
  "role": "Admin",
  "firstName": "Admin",
  "lastName": "User",
  "username": "admin"
}
```

## Superset Integration

### Quick Start

1. **Start the OAuth server:**
   ```bash
   cd oauthProject
   npm install
   npm run dev
   ```

2. **Configure Superset environment** (docker/.env-local):
   ```bash
   OAUTH_TENANT=tenant1
   OAUTH_SERVER_BASE_URL=http://host.docker.internal:3000
   OAUTH_CLIENT_ID=superset-client
   OAUTH_CLIENT_SECRET=superset-secret-key
   ```

3. **Restart Superset:**
   ```bash
   docker compose down && docker compose up -d
   ```

4. **Access Superset** at http://localhost:8088
   - Click "Login with custom-oauth"
   - Use credentials from users.json (e.g., admin/admin123 for tenant1)

### Test Users

| Username | Password | Tenant | Role |
|----------|----------|--------|------|
| admin | admin123 | tenant1 | Admin |
| analyst | analyst123 | tenant1 | Alpha |
| viewer | viewer123 | tenant1 | Gamma |
| admin2 | admin123 | tenant2 | Admin |
| analyst2 | analyst123 | tenant2 | Alpha |

### Changing Tenant

To switch tenants, update the `OAUTH_TENANT` environment variable in Superset's docker/.env-local and restart the service.

### Accessing Tenant in Superset

The tenant is stored in the Flask session after login. You can access it in custom code:

```python
from flask import session
tenant = session.get("oauth_tenant", "default")
```

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `JWT_SECRET` | `your-super-secret...` | Secret for signing JWTs |
| `JWT_EXPIRES_IN` | `1h` | Access token expiration |
| `REFRESH_TOKEN_EXPIRES_IN` | `7d` | Refresh token expiration |

## Production Considerations

- Replace `users.json` with a proper database
- Use RSA keys instead of HS256 for JWT signing
- Store authorization codes in Redis/DynamoDB
- Use proper password hashing (bcrypt)
- Enable HTTPS
