import type { INestApplication } from '@nestjs/common';
import type { OpenAPIObject } from '@nestjs/swagger';
import { apiReference } from '@scalar/nestjs-api-reference';
import { randomBytes } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { static as serveStatic } from 'express';
import type { Request, Response } from 'express';
import helmet from 'helmet';

export function mountApiDocs(app: INestApplication, document: OpenAPIObject) {
  const assets = resolve(dirname(require.resolve('@scalar/api-reference')), 'browser');
  app.use('/api/docs/assets', serveStatic(assets, { index: false, fallthrough: false }));
  app.use('/api/openapi.json', (_req: Request, res: Response) => res.json(document));
  app.use('/api/docs', (req: Request, res: Response, next: () => void) => {
    if (req.method !== 'GET' || !['', '/'].includes(req.path)) return next();
    const nonce = randomBytes(18).toString('base64');
    helmet.contentSecurityPolicy({
      directives: {
        scriptSrc: ["'self'", `'nonce-${nonce}'`],
        styleSrc: ["'self'", "'unsafe-inline'"],
        fontSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"],
        imgSrc: ["'self'", 'data:', 'blob:'],
        upgradeInsecureRequests: null,
      },
    })(req, res, () => {
      const render = apiReference({
        url: '/api/openapi.json',
        cdn: '/api/docs/assets/standalone.js',
        nonce,
        pageTitle: 'Silver · API 文件',
        theme: 'default',
        layout: 'modern',
        darkMode: false,
        withDefaultFonts: false,
        hideClientButton: true,
        persistAuth: false,
        showDeveloperTools: 'never',
        telemetry: false,
        agent: { disabled: true },
        customCss: `
          .light-mode { --scalar-color-accent: #254c3e; --scalar-background-1: #fcfdfb; --scalar-background-2: #f3f5ef; --scalar-border-color: #e2e8df; }
          .dark-mode { --scalar-color-accent: #a7d2b6; }
          :root { --scalar-font: system-ui, "Microsoft JhengHei", sans-serif; }
        `,
      }) as (req: Request, res: Response) => void;
      render(req, res);
    });
  });
}
