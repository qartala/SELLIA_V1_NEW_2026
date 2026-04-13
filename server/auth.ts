
import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { AuthRequest } from './types.js';
import { getDb } from './db.js';

const DEFAULT_SECRET = 'sellia-secret-key-change-in-production-2026';
const JWT_SECRET = process.env.JWT_SECRET || DEFAULT_SECRET;
const JWT_EXPIRES_IN = '7d';

// In production, refuse to start with the default secret — it's publicly known
if (process.env.NODE_ENV === 'production' && JWT_SECRET === DEFAULT_SECRET) {
  console.error('[FATAL] JWT_SECRET env var is not set. Using the default secret in production is a critical security vulnerability. Set a strong random secret and restart.');
  process.exit(1);
}

export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, 10);
}

export function comparePassword(password: string, hash: string): boolean {
  return bcrypt.compareSync(password, hash);
}

export function generateToken(userId: number): string {
  return jwt.sign({ userId }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

export function verifyToken(token: string): { userId: number } | null {
  try {
    return jwt.verify(token, JWT_SECRET) as { userId: number };
  } catch (error) {
    console.error('Verify token error:', error);
    return null;
  }
}

// In-memory cache for user auth data — avoids a DB query on every request.
// TTL: 60 seconds. Invalidated on permission changes via clearAuthCache().
const _authCache = new Map<number, { data: { id: number; role: string; parent_user_id: number | null; permissions: string | null }; expiresAt: number }>();
const AUTH_CACHE_TTL = 60_000;

export function clearAuthCache(userId: number) {
  _authCache.delete(userId);
}

function getCachedUser(userId: number) {
  const entry = _authCache.get(userId);
  if (entry && Date.now() < entry.expiresAt) return entry.data;
  _authCache.delete(userId);
  return null;
}

export function authMiddleware(req: AuthRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    console.error('Auth middleware error: No auth header or invalid format');
    res.status(401).json({ error: 'Token de autenticación requerido' });
    return;
  }

  const token = authHeader.split(' ')[1];
  const decoded = verifyToken(token);
  if (!decoded) {
    console.error('Auth middleware error: Invalid token', token);
    res.status(401).json({ error: 'Token inválido o expirado' });
    return;
  }

  // Try cache first, then DB
  let user = getCachedUser(decoded.userId);
  if (!user) {
    const db = getDb();
    user = db.prepare('SELECT id, role, parent_user_id, permissions FROM users WHERE id = ?').get(decoded.userId) as any;
    if (!user) {
      res.status(401).json({ error: 'Usuario no encontrado' });
      return;
    }
    _authCache.set(decoded.userId, { data: user, expiresAt: Date.now() + AUTH_CACHE_TTL });
  }

  req.actualUserId = user.id;

  if (user.parent_user_id) {
    req.userId = user.parent_user_id;
    try { req.userPermissions = user.permissions ? JSON.parse(user.permissions) : {}; } catch (_) { req.userPermissions = {}; }
  } else {
    req.userId = user.id;
    req.userPermissions = null;
  }

  next();
}

/** Block sub-users from accessing owner-only routes (KB, admin, Gmail, etc.) */
export function blockSubUsers(req: AuthRequest, res: Response, next: NextFunction): void {
  if (req.userPermissions !== null && req.userPermissions !== undefined) {
    res.status(403).json({ error: 'Esta sección solo está disponible para el administrador del negocio.' });
    return;
  }
  next();
}

/** Require a specific module permission for sub-users (owners always pass) */
export function requirePermission(module: string) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (req.userPermissions === null || req.userPermissions === undefined) {
      // Not a sub-user — full access
      next();
      return;
    }
    if (req.userPermissions[module]) {
      next();
      return;
    }
    res.status(403).json({ error: 'No tienes permiso para acceder a este módulo.' });
  };
}
