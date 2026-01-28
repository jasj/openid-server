import { Router, Request, Response } from 'express';
import {
  findUser,
  validatePassword,
  findClient,
  validateClientSecret,
  isValidRedirectUri,
  isTenantAllowed,
  findUserById,
} from '../utils/users';
import {
  generateAuthorizationCode,
  validateAuthorizationCode,
  generateAccessToken,
  generateRefreshToken,
  generateIdToken,
  verifyAccessToken,
  verifyRefreshToken,
} from '../utils/tokens';
import { renderLoginPage } from '../utils/login-page';

const router = Router({ mergeParams: true });

// GET /:tenant/oauth/authorize
router.get('/oauth/authorize', (req: Request, res: Response) => {
  const tenant = req.params.tenant;
  const { response_type, client_id, redirect_uri, scope, state } = req.query as Record<string, string>;

  if (!tenant) {
    return res.status(400).json({ error: 'invalid_request', error_description: 'Tenant is required' });
  }

  if (response_type !== 'code') {
    return res.status(400).json({
      error: 'unsupported_response_type',
      error_description: 'Only code response type is supported',
    });
  }

  if (!client_id) {
    return res.status(400).json({ error: 'invalid_request', error_description: 'client_id is required' });
  }

  const client = findClient(client_id);
  if (!client) {
    return res.status(400).json({ error: 'invalid_client', error_description: 'Unknown client' });
  }

  if (!redirect_uri) {
    return res.status(400).json({ error: 'invalid_request', error_description: 'redirect_uri is required' });
  }

  if (!isValidRedirectUri(client, redirect_uri)) {
    return res.status(400).json({ error: 'invalid_request', error_description: 'Invalid redirect_uri' });
  }

  if (!isTenantAllowed(client, tenant)) {
    return res.status(403).json({ error: 'access_denied', error_description: 'Tenant not allowed for this client' });
  }

  const loginParams = new URLSearchParams({
    client_id,
    redirect_uri,
    response_type,
    ...(scope && { scope }),
    ...(state && { state }),
  });

  res.redirect(`/${tenant}/login?${loginParams.toString()}`);
});

// GET /:tenant/login - Login page
router.get('/login', (req: Request, res: Response) => {
  const tenant = req.params.tenant;
  const queryParams = req.query as Record<string, string>;

  res.setHeader('Content-Type', 'text/html');
  res.send(renderLoginPage(tenant, undefined, queryParams));
});

// POST /:tenant/login - Login submit
router.post('/login', (req: Request, res: Response) => {
  const tenant = req.params.tenant;
  const { username, password, client_id, redirect_uri, response_type, scope, state } = req.body;

  if (!tenant) {
    return res.status(400).json({ error: 'invalid_request', error_description: 'Tenant is required' });
  }

  if (!username || !password) {
    res.setHeader('Content-Type', 'text/html');
    return res.status(400).send(renderLoginPage(tenant, 'Username and password are required', req.body));
  }

  const user = findUser(username, tenant);
  if (!user) {
    res.setHeader('Content-Type', 'text/html');
    return res.status(401).send(renderLoginPage(tenant, 'Invalid username or password', req.body));
  }

  if (!validatePassword(user, password)) {
    res.setHeader('Content-Type', 'text/html');
    return res.status(401).send(renderLoginPage(tenant, 'Invalid username or password', req.body));
  }

  if (!client_id) {
    res.setHeader('Content-Type', 'text/html');
    return res.status(400).send(renderLoginPage(tenant, 'Invalid OAuth request: missing client_id', req.body));
  }

  const client = findClient(client_id);
  if (!client) {
    res.setHeader('Content-Type', 'text/html');
    return res.status(400).send(renderLoginPage(tenant, 'Invalid OAuth client', req.body));
  }

  if (!redirect_uri || !isValidRedirectUri(client, redirect_uri)) {
    res.setHeader('Content-Type', 'text/html');
    return res.status(400).send(renderLoginPage(tenant, 'Invalid redirect URI', req.body));
  }

  const code = generateAuthorizationCode(client_id, user.id, tenant, redirect_uri, scope);

  const redirectUrl = new URL(redirect_uri);
  redirectUrl.searchParams.set('code', code);
  if (state) {
    redirectUrl.searchParams.set('state', state);
  }

  res.redirect(redirectUrl.toString());
});

// POST /:tenant/oauth/token
router.post('/oauth/token', (req: Request, res: Response) => {
  const tenant = req.params.tenant;
  const { grant_type, code, redirect_uri, client_id, client_secret, refresh_token } = req.body;

  if (!tenant) {
    return res.status(400).json({ error: 'invalid_request', error_description: 'Tenant is required' });
  }

  if (!client_id || !client_secret) {
    return res.status(401).json({ error: 'invalid_client', error_description: 'Client credentials required' });
  }

  const client = findClient(client_id);
  if (!client || !validateClientSecret(client, client_secret)) {
    return res.status(401).json({ error: 'invalid_client', error_description: 'Invalid client credentials' });
  }

  if (grant_type === 'authorization_code') {
    if (!code || !redirect_uri) {
      return res.status(400).json({ error: 'invalid_request', error_description: 'Code and redirect_uri required' });
    }

    const authCode = validateAuthorizationCode(code, client_id, redirect_uri);
    if (!authCode) {
      return res.status(400).json({ error: 'invalid_grant', error_description: 'Invalid or expired authorization code' });
    }

    if (authCode.tenant !== tenant) {
      return res.status(400).json({ error: 'invalid_grant', error_description: 'Tenant mismatch' });
    }

    const user = findUserById(authCode.userId);
    if (!user) {
      return res.status(400).json({ error: 'invalid_grant', error_description: 'User not found' });
    }

    const accessToken = generateAccessToken(user);
    const refreshTokenValue = generateRefreshToken(user);
    const idToken = generateIdToken(user, client_id);

    return res.json({
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: 3600,
      refresh_token: refreshTokenValue,
      id_token: idToken,
      scope: authCode.scope || 'openid profile email',
    });
  } else if (grant_type === 'refresh_token') {
    if (!refresh_token) {
      return res.status(400).json({ error: 'invalid_request', error_description: 'Refresh token required' });
    }

    const decoded = verifyRefreshToken(refresh_token);
    if (!decoded) {
      return res.status(400).json({ error: 'invalid_grant', error_description: 'Invalid refresh token' });
    }

    if (decoded.tenant !== tenant) {
      return res.status(400).json({ error: 'invalid_grant', error_description: 'Tenant mismatch' });
    }

    const user = findUserById(decoded.sub);
    if (!user) {
      return res.status(400).json({ error: 'invalid_grant', error_description: 'User not found' });
    }

    const newAccessToken = generateAccessToken(user);
    const newRefreshToken = generateRefreshToken(user);

    return res.json({
      access_token: newAccessToken,
      token_type: 'Bearer',
      expires_in: 3600,
      refresh_token: newRefreshToken,
    });
  } else {
    return res.status(400).json({ error: 'unsupported_grant_type', error_description: 'Unsupported grant type' });
  }
});

// GET /:tenant/oauth/userinfo
router.get('/oauth/userinfo', (req: Request, res: Response) => {
  const tenant = req.params.tenant;
  const authHeader = req.headers.authorization;

  if (!tenant) {
    return res.status(400).json({ error: 'invalid_request', error_description: 'Tenant is required' });
  }

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'invalid_token', error_description: 'Access token required' });
  }

  const accessToken = authHeader.substring(7);
  const tokenPayload = verifyAccessToken(accessToken);

  if (!tokenPayload) {
    return res.status(401).json({ error: 'invalid_token', error_description: 'Invalid or expired access token' });
  }

  if (tokenPayload.tenant !== tenant) {
    return res.status(403).json({ error: 'access_denied', error_description: 'Token tenant does not match request tenant' });
  }

  res.json({
    sub: tokenPayload.sub,
    email: tokenPayload.email,
    email_verified: true,
    name: `${tokenPayload.firstName} ${tokenPayload.lastName}`,
    given_name: tokenPayload.firstName,
    family_name: tokenPayload.lastName,
    preferred_username: tokenPayload.username,
    tenant: tokenPayload.tenant,
    role: tokenPayload.role,
  });
});

// GET /:tenant/.well-known/openid-configuration
router.get('/.well-known/openid-configuration', (req: Request, res: Response) => {
  const tenant = req.params.tenant;
  const protocol = req.headers['x-forwarded-proto'] || 'http';
  const host = req.headers.host || 'localhost:3000';
  const baseUrl = `${protocol}://${host}`;

  res.json({
    issuer: `${baseUrl}/${tenant}`,
    authorization_endpoint: `${baseUrl}/${tenant}/oauth/authorize`,
    token_endpoint: `${baseUrl}/${tenant}/oauth/token`,
    userinfo_endpoint: `${baseUrl}/${tenant}/oauth/userinfo`,
    jwks_uri: `${baseUrl}/.well-known/jwks.json`,
    response_types_supported: ['code'],
    subject_types_supported: ['public'],
    id_token_signing_alg_values_supported: ['HS256'],
    scopes_supported: ['openid', 'profile', 'email'],
    token_endpoint_auth_methods_supported: ['client_secret_post', 'client_secret_basic'],
    claims_supported: [
      'sub',
      'email',
      'email_verified',
      'name',
      'given_name',
      'family_name',
      'preferred_username',
      'tenant',
      'role',
    ],
  });
});

export { router as oauthRouter };
