import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import {
  Module,
  Catch,
  ExceptionFilter,
  ArgumentsHost,
  HttpException,
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { json } from 'express';
import { ZodError } from 'zod';
import { Prisma } from '@prisma/client';
import { Database } from './database';
import { Security, EDITOR_HINT_COOKIE, clearSessionCookies } from './security';
import { ContentService } from './content.service';
import { ApiController } from './api.controller';
import { settings, validateEnvironment } from './config';
import { Inject } from '@nestjs/common';
import { DomainError } from './domain';
import { completeOpenApi, publicOpenApi } from './openapi';
import { WebsiteService } from './website.service';
import { mountApiDocs } from './api-docs';
@Injectable()
class AdminGuard implements CanActivate {
  constructor(@Inject(Security) private security: Security) {}
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest();
    const path = req.path.toLowerCase().replace(/\/+$/, '');
    if (path.startsWith('/api/v1/admin/') && path !== '/api/v1/admin/login')
      try {
        await this.security.user(req);
      } catch (error) {
        // Expired or revoked session: drop the stale cookies (including the public site's
        // "signed in" hint) so the browser stops presenting them.
        if (
          error instanceof UnauthorizedException &&
          (req.cookies?.silver_session || req.cookies?.[EDITOR_HINT_COOKIE])
        )
          clearSessionCookies(ctx.switchToHttp().getResponse());
        throw error;
      }
    return true;
  }
}
@Catch()
class Errors implements ExceptionFilter {
  catch(e: unknown, host: ArgumentsHost) {
    let status = 500,
      message = '伺服器暫時無法處理請求',
      details: unknown;
    if (e instanceof HttpException) {
      status = e.getStatus();
      const response = e.getResponse();
      message = typeof response === 'string' ? response : (response as any).message;
      details = typeof response === 'object' ? (response as any).details : undefined;
    } else if (e instanceof ZodError) {
      status = 400;
      message = '輸入資料不符合規格';
      details = e.issues;
    } else if (e instanceof Prisma.PrismaClientKnownRequestError) {
      status = e.code === 'P2002' || e.code === 'P2034' ? 409 : e.code === 'P2025' ? 404 : 500;
      message = status === 409 ? '資料衝突，請重新載入' : status === 404 ? '找不到資料' : message;
    } else if ((e as any)?.type === 'entity.parse.failed') {
      status = 400;
      message = 'JSON 格式不正確';
    } else if ((e as any)?.type === 'entity.too.large') {
      status = 413;
      message = '請求內容過大';
    } else if (e instanceof DomainError) {
      status = 400;
      message = e.message;
    }
    if (status === 500)
      console.error(
        JSON.stringify({
          level: 'error',
          event: 'request.failed',
          message: e instanceof Error ? e.message : 'unknown',
        }),
      );
    host
      .switchToHttp()
      .getResponse()
      .status(status)
      .json({ error: { code: String(status), message, details } });
  }
}
@Module({
  controllers: [ApiController],
  providers: [
    Database,
    Security,
    ContentService,
    WebsiteService,
    { provide: APP_GUARD, useClass: AdminGuard },
  ],
})
export class AppModule {}
export async function createApp() {
  validateEnvironment();
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  app.use(helmet());
  app.use(cookieParser());
  app.use(json({ limit: '1mb' }));
  if (process.env.TRUST_PROXY === '1') app.getHttpAdapter().getInstance().set('trust proxy', 1);
  app.enableCors({ origin: [settings.adminOrigin, settings.webOrigin], credentials: true });
  app.useGlobalFilters(new Errors());
  app.enableShutdownHooks();
  await app.get(ContentService).initializeMediaIndex();
  await app.get(WebsiteService).initializeLegacyTargets();
  await app.get(ContentService).initializeSiteSettings();
  app.use((req: any, res: any, next: any) => {
    if (req.path.startsWith('/api/')) res.setHeader('Cache-Control', 'no-store');
    next();
  });
  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('Silver Content API')
      .setDescription(
        '企業內容 API。公開內容只含已發布的指定語言版本。管理寫入需 session cookie、Origin 與 X-CSRF-Token。動態欄位見 /api/v1/schemas/{type}；完整範例見 docs/API.md。',
      )
      .setVersion('1.0.0')
      .addCookieAuth('silver_session')
      .build(),
  );
  mountApiDocs(app, publicOpenApi(completeOpenApi(document)));
  return app;
}
if (require.main === module)
  createApp()
    .then((app) => app.listen(settings.port, '0.0.0.0'))
    .catch((e) => {
      console.error(e);
      process.exitCode = 1;
    });
