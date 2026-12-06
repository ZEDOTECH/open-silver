import type { OpenAPIObject } from '@nestjs/swagger';
import { z } from 'zod';
import { modelSchema } from './domain';

/** Keep request contracts visible in Swagger even when handlers accept unknown for Zod validation. */
export function completeOpenApi(document: OpenAPIObject) {
  const locale = { type: 'string', enum: ['zh-TW', 'en'] };
  const string = { type: 'string' };
  const revision = {
    type: 'object',
    required: ['locale', 'expectedRevision'],
    properties: { locale, expectedRevision: { type: 'integer', minimum: 1 } },
  };
  const draft = {
    type: 'object',
    required: ['locale', 'slug', 'data', 'expectedRevision'],
    additionalProperties: false,
    properties: {
      locale,
      slug: { type: 'string', maxLength: 200 },
      data: {
        type: 'object',
        additionalProperties: true,
        description: '依 /schemas/{type} 的動態模型驗證',
      },
      seo: {
        type: 'object',
        properties: {
          title: { type: 'string', maxLength: 160 },
          description: { type: 'string', maxLength: 320 },
        },
      },
      page: {
        type: 'object',
        description: 'schemaVersion:1 的品牌元件配置；詳細欄位見 docs/API.md',
        additionalProperties: true,
      },
      expectedRevision: { type: 'integer', minimum: 0 },
    },
  };
  const models = {
    type: 'object',
    required: ['definition', 'expectedVersion'],
    properties: {
      definition: z.toJSONSchema(modelSchema),
      expectedVersion: { type: 'integer', minimum: 0 },
    },
  };
  const requests: Record<string, Record<string, unknown>> = {
    'post /api/v1/admin/pages/order': {
      type: 'object',
      required: ['ids', 'expectedIds'],
      additionalProperties: false,
      properties: {
        ids: {
          type: 'array',
          items: { type: 'string', format: 'uuid' },
          description: '所有使用中頁面的目標順序',
        },
        expectedIds: {
          type: 'array',
          items: { type: 'string', format: 'uuid' },
          description: '載入時的頁面順序，用於衝突檢查',
        },
      },
    },
    'post /api/v1/admin/models': models,
    'put /api/v1/admin/models/{id}': models,
    'post /api/v1/admin/content/{type}': draft,
    'put /api/v1/admin/content/{type}/{id}': draft,
    'post /api/v1/admin/entries/{id}/publish': revision,
    'post /api/v1/admin/entries/{id}/unpublish': revision,
    'post /api/v1/admin/entries/{id}/preview': {
      type: 'object',
      required: ['locale'],
      properties: { locale },
    },
    'post /api/v1/inquiries': {
      type: 'object',
      required: ['name', 'email', 'message'],
      properties: {
        name: { type: 'string', maxLength: 100 },
        email: { type: 'string', format: 'email' },
        message: { type: 'string', minLength: 5, maxLength: 5000 },
        website: { type: 'string', description: '蜜罐，正常訪客請留空' },
      },
    },
    'patch /api/v1/admin/inquiries/{id}': {
      type: 'object',
      required: ['status'],
      properties: { status: { type: 'string', enum: ['NEW', 'READ', 'DONE'] } },
    },
    'post /api/v1/admin/users': {
      type: 'object',
      required: ['name', 'email', 'password', 'role'],
      properties: {
        name: string,
        email: { type: 'string', format: 'email' },
        password: { type: 'string', minLength: 12, maxLength: 128 },
        role: { type: 'string', enum: ['BUILDER', 'ADMIN', 'EDITOR'] },
      },
    },
    'patch /api/v1/admin/users/{id}': {
      type: 'object',
      properties: {
        active: { type: 'boolean' },
        password: { type: 'string', minLength: 12, maxLength: 128 },
      },
    },
  };
  for (const [route, schema] of Object.entries(requests)) {
    const [method, path] = route.split(' ');
    const operation = (document.paths[path] as any)?.[method];
    if (operation)
      operation.requestBody = { required: true, content: { 'application/json': { schema } } };
  }
  for (const [path, item] of Object.entries(document.paths))
    for (const [method, operation] of Object.entries(item ?? {})) {
      if (!['get', 'post', 'put', 'patch', 'delete'].includes(method)) continue;
      const op = operation as any;
      op.tags = [path.includes('/admin/') ? '後台管理' : '公開內容'];
      if (path === '/api/v1/health') op.tags = ['服務狀態'];
      if (path.includes('/admin/models')) op.tags = ['資料模型'];
      if (['/api/v1/admin/login', '/api/v1/admin/me', '/api/v1/admin/logout'].includes(path))
        op.tags = ['登入與工作階段'];
      if (path.includes('/schemas/')) op.tags = ['動態模型描述'];
      if (path.includes('/admin/') && !path.endsWith('/login')) {
        op.security = [{ cookie: [] }];
        if (method !== 'get')
          op.parameters = [
            ...(op.parameters ?? []),
            { in: 'header', name: 'X-CSRF-Token', required: true, schema: string },
          ];
      }
      op.responses = {
        ...op.responses,
        '400': { description: '驗證失敗' },
        '401': { description: '需要登入或預覽已過期' },
        '403': { description: '權限或 CSRF 不符' },
        '404': { description: '未公開或不存在' },
        '409': { description: '修訂／唯一性衝突' },
        '429': { description: '請求過於頻繁' },
      };
    }
  const upload = document.paths['/api/v1/admin/media']?.post;
  if (upload)
    upload.requestBody = {
      required: true,
      content: {
        'multipart/form-data': {
          schema: {
            type: 'object',
            required: ['file'],
            properties: {
              file: { type: 'string', format: 'binary' },
              alt: { type: 'string', maxLength: 300 },
            },
          },
        },
      },
    };
  for (const path of ['/api/v1/content/{type}', '/api/v1/pages']) {
    const op = document.paths[path]?.get;
    if (op)
      op.parameters = [
        ...(op.parameters ?? []).filter((p: any) => p.name !== 'locale'),
        ...[
          'locale',
          'slug',
          'filterField',
          'filterValue',
          ...(path.endsWith('pages') ? ['path'] : []),
        ].map((name) => ({
          in: 'query',
          name,
          required: false,
          schema: name === 'locale' ? locale : string,
        })),
        { in: 'query', name: 'page', required: false, schema: { type: 'integer', minimum: 1 } },
        {
          in: 'query',
          name: 'pageSize',
          required: false,
          schema: { type: 'integer', minimum: 1, maximum: 100 },
        },
      ] as any;
  }
  return document;
}

/** The externally published contract contains frontend operations only. */
export function publicOpenApi(document: OpenAPIObject): OpenAPIObject {
  document.paths = Object.fromEntries(
    Object.entries(document.paths).filter(
      ([path]) =>
        !path.includes('/admin/') && !['/api/v1/preview', '/api/v1/health'].includes(path),
    ),
  );
  document.info.description = `前台網站資料 API。僅回傳指定語言的已發布內容與公開欄位，無需管理帳號。\n\n先讀取 /site 與 /site/structure 取得品牌、頁面路徑及導覽，再依 pages 或 content 取得內容；/schemas 提供可用模型及公開欄位。\n\n範例：GET /api/v1/content/blog_posts?locale=zh-TW&page=1&pageSize=12；GET /api/v1/pages?path=about&locale=zh-TW。\n\n聯絡表單使用 POST /api/v1/inquiries；沒有公開收件讀取介面。`;
  document.security = [];
  const string = { type: 'string' };
  document.components = {
    schemas: {
      Error: {
        type: 'object',
        required: ['error'],
        properties: {
          error: {
            type: 'object',
            required: ['code', 'message'],
            properties: { code: string, message: string, details: {} },
          },
        },
      },
      Content: {
        type: 'object',
        required: ['id', 'type', 'locale', 'slug', 'data'],
        properties: {
          id: { type: 'string', format: 'uuid' },
          type: string,
          locale: { type: 'string', enum: ['zh-TW', 'en'] },
          slug: string,
          data: {
            type: 'object',
            additionalProperties: true,
            description: '依公開模型欄位動態產生',
          },
          seo: { type: 'object', properties: { title: string, description: string } },
          page: {
            type: 'object',
            nullable: true,
            additionalProperties: true,
            description: 'schemaVersion:1 品牌元件配置',
          },
          translations: {
            type: 'array',
            items: { type: 'object', properties: { locale: string, slug: string } },
          },
        },
      },
      Pagination: {
        type: 'object',
        required: ['page', 'pageSize', 'total'],
        properties: {
          page: { type: 'integer' },
          pageSize: { type: 'integer' },
          total: { type: 'integer' },
        },
      },
      Navigation: {
        type: 'object',
        properties: {
          id: string,
          title: string,
          url: string,
          target: { type: 'object', additionalProperties: true },
        },
      },
    },
  } as any;
  for (const [path, item] of Object.entries(document.paths))
    for (const [method, value] of Object.entries(item ?? {})) {
      if (!['get', 'post'].includes(method)) continue;
      const op = value as any;
      delete op.security;
      let schema: any = { type: 'object', additionalProperties: true };
      const content = { $ref: '#/components/schemas/Content' };
      if (path === '/api/v1/pages' || path === '/api/v1/content/{type}')
        schema = {
          type: 'object',
          required: ['data', 'meta'],
          properties: {
            data: { type: 'array', items: content },
            meta: { $ref: '#/components/schemas/Pagination' },
            redirect: string,
          },
        };
      else if (path === '/api/v1/site' || path === '/api/v1/content/{type}/{id}')
        schema = {
          type: 'object',
          properties: { data: { ...content, nullable: path.endsWith('/site') } },
        };
      else if (path === '/api/v1/site/structure')
        schema = {
          type: 'object',
          properties: {
            data: {
              type: 'object',
              properties: {
                version: { type: 'integer' },
                unchanged: { type: 'boolean' },
                navigation: { type: 'array', items: { $ref: '#/components/schemas/Navigation' } },
                pages: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      id: string,
                      title: string,
                      slug: string,
                      url: string,
                      translations: {
                        type: 'array',
                        items: { type: 'object', properties: { locale: string, url: string } },
                      },
                    },
                  },
                },
                collections: {
                  type: 'array',
                  items: { type: 'object', properties: { key: string, name: string, url: string } },
                },
              },
            },
          },
        };
      else if (path === '/api/v1/inquiries')
        schema = {
          type: 'object',
          properties: {
            data: { type: 'object', properties: { received: { type: 'boolean', example: true } } },
          },
        };
      else if (path.includes('/schemas')) {
        const model = {
          type: 'object',
          properties: {
            key: string,
            name: string,
            nameEn: string,
            singleton: { type: 'boolean' },
            version: { type: 'integer' },
            fields: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  key: string,
                  label: string,
                  type: string,
                  required: { type: 'boolean' },
                  target: string,
                  multiple: { type: 'boolean' },
                },
              },
            },
          },
        };
        schema = {
          type: 'object',
          properties: { data: path.endsWith('/schemas') ? { type: 'array', items: model } : model },
        };
      }
      const status = method === 'post' ? '201' : '200';
      op.responses[status] = {
        description: '成功',
        content: {
          [path.includes('/media/') ? 'application/octet-stream' : 'application/json']: {
            schema: path.includes('/media/') ? { type: 'string', format: 'binary' } : schema,
          },
        },
      };
      for (const code of ['400', '403', '404', '429'])
        if (op.responses[code])
          op.responses[code].content = {
            'application/json': { schema: { $ref: '#/components/schemas/Error' } },
          };
      if (path === '/api/v1/site/structure')
        op.parameters = ['locale', 'version'].map((name) => ({
          in: 'query',
          name,
          required: false,
          schema: string,
        }));
    }
  document.tags = [{ name: '公開內容' }, { name: '動態模型描述' }];
  return document;
}
