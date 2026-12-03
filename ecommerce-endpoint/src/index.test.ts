import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';
import manifestJson from '../lumibase-extension.json';
import extension, { handler, manifest } from './index';

function app() {
  const a = new Hono();
  handler(a);
  return a;
}

describe('ecommerce-endpoint', () => {
  it('keeps the source manifest in sync with lumibase-extension.json', () => {
    expect(manifest.version).toBe(manifestJson.version);
    expect(manifest.type).toBe(manifestJson.type);
    expect(manifest.description).toBe(manifestJson.description);
    expect([...manifest.requiredCapabilities]).toEqual(manifestJson.capabilities);
    expect(extension.handler).toBe(handler);
  });

  it('GET / reports status', async () => {
    const res = await app().request('/');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: { ok: true, provider: 'shopify', products: 5 } });
  });

  it('GET /products lists products', async () => {
    const res = await app().request('/products');
    const body = (await res.json()) as { data: { id: string }[] };
    expect(res.status).toBe(200);
    expect(body.data).toHaveLength(5);
  });

  it('GET /products/:id returns one product or 404', async () => {
    const ok = await app().request('/products/prod_003');
    expect(ok.status).toBe(200);
    expect(((await ok.json()) as { data: { id: string } }).data.id).toBe('prod_003');

    const missing = await app().request('/products/nope');
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({ errors: [{ message: 'Product not found' }] });
  });
});
