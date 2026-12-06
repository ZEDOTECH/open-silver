import { randomBytes, scryptSync, timingSafeEqual, createHash, createHmac } from 'node:crypto';
import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
  TooManyRequestsException,
} from './support';
import { Database } from './database';
import { settings } from './config';
import type { Request, Response } from 'express';
import { Inject } from '@nestjs/common';
export const hashToken = (v: string) => createHash('sha256').update(v).digest('hex');
const SESSION_DURATION_MS = 30 * 24 * 60 * 60 * 1000;
/**
 * Readable, non-secret hint that this browser has signed in to the admin. The public site only
 * checks the session (and shows its "edit this page" button) when it is present, so ordinary
 * visitors never cause an API call. It grants nothing by itself.
 */
export const EDITOR_HINT_COOKIE = 'silver_editor';
const sessionCookie = () => ({
  secure: settings.secure,
  sameSite: 'lax' as const,
  path: '/',
});
/** Forget the session and the hint cookie in this browser. */
export function clearSessionCookies(res: Response) {
  res.clearCookie('silver_session', { ...sessionCookie(), httpOnly: true });
  res.clearCookie(EDITOR_HINT_COOKIE, sessionCookie());
}
/** Draft preview links stay valid for 30 minutes (mirrors PREVIEW_TTL_SECONDS in @silver/contracts). */
export const PREVIEW_TTL_SECONDS = 30 * 60;
export function passwordHash(password: string) {
  const salt = randomBytes(16).toString('hex');
  return salt + ':' + scryptSync(password, salt, 64).toString('hex');
}
export function passwordMatches(password: string, encoded: string) {
  const [salt, hash] = encoded.split(':');
  const actual = scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  return expected.length === actual.length && timingSafeEqual(actual, expected);
}
@Injectable()
export class Security {
  constructor(@Inject(Database) private db: Database) {}
  async rate(key: string, max: number, seconds: number) {
    const now = new Date();
    await this.db.rateLimit.deleteMany({ where: { resetsAt: { lt: now } } });
    const row = await this.db.rateLimit.upsert({
      where: { key },
      create: { key, hits: 1, resetsAt: new Date(Date.now() + seconds * 1000) },
      update: { hits: { increment: 1 } },
    });
    if (row.hits > max) throw new TooManyRequestsException();
  }
  async user(req: Request, roles?: string[]) {
    const token = req.cookies?.silver_session;
    if (!token) throw new UnauthorizedException('請先登入');
    const session = await this.db.session.findUnique({
      where: { id: hashToken(token) },
      include: { user: true },
    });
    if (!session || session.expiresAt < new Date() || !session.user.active)
      throw new UnauthorizedException('登入已過期');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      if (
        !req.headers.origin ||
        ![settings.adminOrigin, settings.docsOrigin].includes(req.headers.origin) ||
        req.headers['x-csrf-token'] !== session.csrf
      )
        throw new ForbiddenException('CSRF 驗證失敗');
    }
    if (roles && !roles.includes(session.user.role)) throw new ForbiddenException('沒有此操作權限');
    return session.user;
  }
  async login(email: string, password: string, req: Request, res: Response) {
    if (
      !req.headers.origin ||
      ![settings.adminOrigin, settings.docsOrigin].includes(req.headers.origin)
    )
      throw new ForbiddenException('來源不允許');
    await this.rate('login:' + req.ip, 20, 900);
    await this.rate('account:' + email, 10, 900);
    const user = await this.db.user.findUnique({ where: { email } });
    if (!user?.active || !passwordMatches(password, user.passwordHash))
      throw new UnauthorizedException('帳號或密碼錯誤');
    const token = randomBytes(32).toString('hex'),
      csrf = randomBytes(24).toString('hex');
    await this.db.session.create({
      data: {
        id: hashToken(token),
        userId: user.id,
        csrf,
        expiresAt: new Date(Date.now() + SESSION_DURATION_MS),
      },
    });
    res.cookie('silver_session', token, {
      ...sessionCookie(),
      httpOnly: true,
      maxAge: SESSION_DURATION_MS,
    });
    res.cookie(EDITOR_HINT_COOKIE, '1', { ...sessionCookie(), maxAge: SESSION_DURATION_MS });
    return { data: { id: user.id, name: user.name, email: user.email, role: user.role, csrf } };
  }
  signPreview(entryId: string, locale: string) {
    const payload = Buffer.from(
      JSON.stringify({ entryId, locale, exp: Date.now() + PREVIEW_TTL_SECONDS * 1000 }),
    ).toString('base64url');
    return (
      payload + '.' + createHmac('sha256', settings.secret).update(payload).digest('base64url')
    );
  }
  verifyPreview(token: string) {
    const [payload, sig] = token.split('.');
    if (!payload || !sig) throw new UnauthorizedException('預覽連結無效');
    const expected = createHmac('sha256', settings.secret).update(payload).digest();
    const given = Buffer.from(sig, 'base64url');
    if (given.length !== expected.length || !timingSafeEqual(given, expected))
      throw new UnauthorizedException('預覽連結無效');
    let data;
    try {
      data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    } catch {
      throw new UnauthorizedException();
    }
    if (typeof data?.exp !== 'number' || data.exp < Date.now())
      throw new UnauthorizedException('預覽連結已過期');
    return data as { entryId: string; locale: string; exp: number };
  }
  /** Like verifyPreview, but an invalid or expired token simply grants nothing. */
  previewScope(token: string | undefined) {
    if (!token) return null;
    try {
      return this.verifyPreview(token);
    } catch {
      return null;
    }
  }
}
