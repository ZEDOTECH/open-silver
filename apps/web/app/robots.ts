import type { MetadataRoute } from 'next';
import { seoOrigin } from '../lib/seo';
export const dynamic = 'force-dynamic';
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/admin/', '/navigation-state'] },
    sitemap: `${seoOrigin()}/sitemap.xml`,
  };
}
