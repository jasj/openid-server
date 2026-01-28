import { Router, Request, Response } from 'express';

const router = Router();

// GET /.well-known/jwks.json
router.get('/jwks.json', (_req: Request, res: Response) => {
  // Note: In production, you should use RSA keys and expose the public key here
  // Since we're using HS256 (symmetric), we return an empty JWKS
  // In production, switch to RS256 and expose the public key
  res.json({ keys: [] });
});

export { router as wellKnownRouter };
