import { createServer, type Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { maptilerProvider } from './maptiler.provider.js';
import { createMapsService } from './maps.service.js';

// Local stub server instead of the real provider (TESTING_STRATEGY §Map providers).
let server: Server;
let base = '';
let mode: 'ok' | '500' | '429' | 'malformed' | 'slow' | 'empty' = 'ok';
let hits = 0;

beforeAll(async () => {
  server = createServer((req, res) => {
    hits++;
    if (mode === 'slow') return; // never answers → client timeout
    if (mode === '500' || mode === '429') return void res.writeHead(Number(mode)).end();
    res.setHeader('content-type', 'application/json');
    if (mode === 'malformed') return void res.end('{"nope":1}');
    if (mode === 'empty') return void res.end('{"features":[]}');
    res.end(
      JSON.stringify({
        features: [
          {
            id: 'poi.1',
            text: 'Seceda',
            place_name: 'Seceda, Ortisei, Italy',
            center: [11.7225, 46.6008],
          },
          { id: 'bad', text: 'Broken', center: [999, 1] }, // dropped, not guessed
        ],
      }),
    );
  });
  await new Promise<void>((r) => server.listen(0, r));
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));

const fresh = (clock = { t: 0 }) => createMapsService(maptilerProvider('k', base), () => clock.t);

describe('maps service', () => {
  it('maps provider features to PlaceResult and drops malformed ones', async () => {
    mode = 'ok';
    expect(await fresh().search('seceda', 5)).toEqual([
      {
        provider: 'maptiler',
        providerPlaceId: 'poi.1',
        name: 'Seceda',
        address: 'Seceda, Ortisei, Italy',
        latitude: 46.6008,
        longitude: 11.7225,
      },
    ]);
  });

  it('caches identical queries', async () => {
    mode = 'ok';
    const svc = fresh();
    hits = 0;
    await svc.search('Seceda', 5);
    await svc.search('seceda', 5);
    expect(hits).toBe(1);
  });

  it('empty results are just empty', async () => {
    mode = 'empty';
    expect(await fresh().search('nowhere', 5)).toEqual([]);
  });

  it.each(['500', '429', 'malformed'] as const)('%s → PROVIDER_UNAVAILABLE', async (m) => {
    mode = m;
    await expect(fresh().search('x-' + m, 5)).rejects.toMatchObject({
      code: 'PROVIDER_UNAVAILABLE',
    });
  });

  it('retries a 5xx once but not a 429', async () => {
    mode = '500';
    hits = 0;
    await fresh()
      .search('retry-500', 5)
      .catch(() => {});
    expect(hits).toBe(2);
    mode = '429';
    hits = 0;
    await fresh()
      .search('retry-429', 5)
      .catch(() => {});
    expect(hits).toBe(1);
  });

  it('opens the circuit after 5 failures for 30s', async () => {
    mode = 'malformed';
    const clock = { t: 0 };
    const svc = fresh(clock);
    for (let i = 0; i < 5; i++) await svc.search(`f${i}`, 5).catch(() => {});
    mode = 'ok';
    hits = 0;
    await expect(svc.search('after', 5)).rejects.toMatchObject({ code: 'PROVIDER_UNAVAILABLE' });
    expect(hits).toBe(0);
    clock.t = 30_001;
    await expect(svc.search('after', 5)).resolves.toHaveLength(1);
  });

  it('times out a hung provider', async () => {
    mode = 'slow';
    await expect(fresh().search('slow', 5)).rejects.toMatchObject({ code: 'PROVIDER_UNAVAILABLE' });
  }, 15_000);

  it('no key configured → unavailable', async () => {
    await expect(createMapsService(null).search('x', 5)).rejects.toMatchObject({
      code: 'PROVIDER_UNAVAILABLE',
    });
  });
});
