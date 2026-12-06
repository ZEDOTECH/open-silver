// `?.` keeps this module importable outside Vite (the block registry test runs it under tsx).
export const API = import.meta.env?.VITE_API_URL ?? 'http://localhost:4000';
let csrf = '';
export function setCsrf(value: string) {
  csrf = value;
}
export async function api<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(API + '/api/v1/' + path, {
    ...options,
    credentials: 'include',
    headers: {
      ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      'X-CSRF-Token': csrf,
      ...options.headers,
    },
  });
  const data = await response.json();
  if (!response.ok) {
    const details = data.error?.details;
    const context = Array.isArray(details)
      ? details
          .map((item: unknown) => (typeof item === 'string' ? item : JSON.stringify(item)))
          .join('、')
      : '';
    throw new Error((data.error?.message ?? '連線失敗') + (context ? `：${context}` : ''));
  }
  return data;
}
export const send = (method: string, body?: unknown): RequestInit => ({
  method,
  ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
});
export async function allAdminContent(type: string, archived = false) {
  let page = 1;
  const data: any[] = [];
  while (true) {
    const result = await api(
      `admin/content/${type}?page=${page++}&pageSize=100&archived=${archived}`,
    );
    data.push(...result.data);
    if (!result.data.length || data.length >= result.meta.total) return data;
  }
}
