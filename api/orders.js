// The bar: drink orders from the app.
// GET  /api/orders                              -> today's orders, newest first, each with done: true|false
// POST /api/orders { action: 'order', name, drink, note? } -> place an order
// POST /api/orders { action: 'done', id }       -> mark an order made
// POST /api/orders { action: 'cancel', id, token } -> take back your own order
import { put, list, del } from '@vercel/blob';
import { checkPassword } from '../lib/guests.js';

const DRINKS = ['open-edition', 'wheels-down', 'wall-label', 'water-taxi', 'golden-hour', 'little-river', 'casa-neos', 'afterparty', 'matcha-hour', 'soft-opening'];
const clip = (v, n) => String(v ?? '').trim().slice(0, n);
const DAY = 24 * 60 * 60 * 1000;

async function listAll(prefix) {
  const out = []; let cursor;
  do { const p = await list({ prefix, cursor, limit: 1000 }); cursor = p.hasMore ? p.cursor : undefined; out.push(...p.blobs); } while (cursor);
  return out;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!checkPassword(req)) return res.status(401).json({ error: 'Wrong password' });
  try {
    if (req.method === 'GET') {
      const since = Date.now() - DAY;
      const [orders, done] = await Promise.all([listAll('bar/orders/'), listAll('bar/done/')]);
      const made = new Set(done.map((b) => b.pathname.split('/')[2]));
      const recent = orders.filter((b) => new Date(b.uploadedAt).getTime() > since);
      const out = (await Promise.all(recent.map(async (b) => {
        try { const { token, ...o } = await (await fetch(b.url, { cache: 'no-store' })).json(); return { ...o, done: made.has(o.id) }; } catch { return null; }
      }))).filter(Boolean).sort((a, b) => b.at - a.at);
      return res.status(200).json({ orders: out });
    }
    if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ error: 'Method not allowed' }); }
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});

    if (body.action === 'order') {
      const name = clip(body.name, 40), drink = clip(body.drink, 40), note = clip(body.note, 80);
      if (!name) return res.status(400).json({ error: 'Add your name first' });
      if (!DRINKS.includes(drink)) return res.status(400).json({ error: 'Pick a drink from the menu' });
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      const token = Math.random().toString(36).slice(2, 12);
      const b = await put(`bar/orders/${id}.json`, JSON.stringify({ id, name, drink, note, at: Date.now(), token }), { access: 'public', addRandomSuffix: true, contentType: 'application/json' });
      return res.status(201).json({ id, token, key: b.url });
    }
    if (body.action === 'done') {
      const id = clip(body.id, 40).replace(/[^a-z0-9]/g, '');
      if (!id) return res.status(400).json({ error: 'Which order?' });
      await put(`bar/done/${id}/made.json`, '{}', { access: 'public', addRandomSuffix: true, contentType: 'application/json' });
      return res.status(200).json({ ok: true });
    }
    if (body.action === 'cancel') {
      const key = clip(body.key, 400);
      if (!key.includes('/bar/orders/')) return res.status(400).json({ error: 'Nothing to cancel' });
      const o = await (await fetch(key, { cache: 'no-store' })).json().catch(() => null);
      if (!o || o.token !== body.token) return res.status(403).json({ error: 'That isn’t your order' });
      await del(key).catch(() => {});
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ error: 'Unknown action' });
  } catch (e) {
    return res.status(500).json({ error: 'Something went wrong. Try again.' });
  }
}
