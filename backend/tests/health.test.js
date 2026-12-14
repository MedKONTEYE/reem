import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';

const app = createApp();

describe('API — socle', () => {
  it('expose une sonde de vivacité sans accès base', async () => {
    const res = await request(app).get('/api/health/live');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
    expect(typeof res.body.data.uptimeSeconds).toBe('number');
  });

  it('renvoie un identifiant de requête dans l’en-tête', async () => {
    const res = await request(app).get('/api/health/live');
    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('décrit les modules de l’API sur la racine', async () => {
    const res = await request(app).get('/api');
    expect(res.status).toBe(200);
    expect(res.body.data.name).toBe('REEM API');
    expect(res.body.data.modules.elections).toBe('planned');
  });

  it('renvoie une 404 normalisée sur une route inconnue', async () => {
    const res = await request(app).get('/api/inconnu');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('ROUTE_NOT_FOUND');
  });

  it('refuse une requête sans jeton sur une route protégée', async () => {
    const express = (await import('express')).default;
    const { authenticate } = await import('../src/middlewares/authenticate.js');
    const { errorHandler } = await import('../src/middlewares/errorHandler.js');

    const local = express();
    local.get('/prive', authenticate, (req, res) => res.json({ ok: true }));
    local.use(errorHandler);

    const res = await request(local).get('/prive');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });
});
