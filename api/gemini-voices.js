// Criação/listagem de vozes customizadas (Gemini Voices API, voice design).
// Protegido por segredo de administrador: o servidor guarda só o hash SHA-256;
// o segredo em si fica fora do repositório. Se VOICE_ADMIN_SECRET estiver
// definido nas variáveis da Vercel, ele tem prioridade sobre o hash embutido.
import { createHash, timingSafeEqual } from 'node:crypto';

const ADMIN_SECRET_SHA256 = '84a89b193290c38330a885d895802b5c67c0ef54ce7f6e9acca499b34d17e2a2';

function authorized(req) {
  const provided = String(req.headers['x-voice-admin'] || '');
  if (!provided) return false;
  const envSecret = String(process.env.VOICE_ADMIN_SECRET || '').trim();
  if (envSecret) {
    const a = Buffer.from(provided);
    const b = Buffer.from(envSecret);
    return a.length === b.length && timingSafeEqual(a, b);
  }
  const hash = createHash('sha256').update(provided).digest('hex');
  const a = Buffer.from(hash);
  const b = Buffer.from(ADMIN_SECRET_SHA256);
  return a.length === b.length && timingSafeEqual(a, b);
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET' && req.query?.ping === '1') {
    return res.status(200).json({ ok: true, endpoint: 'gemini-voices', version: 1 });
  }
  if (!authorized(req)) return res.status(401).json({ error: 'unauthorized' });

  const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return res.status(503).json({ error: 'gemini_not_configured' });

  try {
    if (req.method === 'GET') {
      const type = String(req.query?.type || 'prompted');
      const upstream = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/voices?type=${encodeURIComponent(type)}&page_size=100`,
        { headers: { 'x-goog-api-key': apiKey } }
      );
      const raw = await upstream.text();
      let data;
      try { data = JSON.parse(raw); } catch { data = { raw: raw.slice(0, 1000) }; }
      if (!upstream.ok) return res.status(upstream.status).json({ error: 'voices_list_failed', details: data });
      const voices = (data.voices || []).map(v => ({
        id: v.id, display_name: v.display_name, type: v.type,
        language_code: v.language_code, expire_time: v.expire_time
      }));
      return res.status(200).json({ ok: true, voices });
    }

    if (req.method === 'POST') {
      const body = req.body || {};
      const displayName = String(body.display_name || '').trim().slice(0, 80);
      const description = String(body.description || '').trim().slice(0, 1000);
      const languageCode = String(body.language_code || 'pt-BR').trim().slice(0, 16);
      if (!displayName || !description) {
        return res.status(400).json({ error: 'display_name_and_description_required' });
      }
      const upstream = await fetch('https://generativelanguage.googleapis.com/v1beta/voices', {
        method: 'POST',
        headers: { 'x-goog-api-key': apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          store: true,
          voice: {
            type: 'prompted',
            display_name: displayName,
            language_code: languageCode,
            prompted: { input: description }
          }
        })
      });
      const raw = await upstream.text();
      let data;
      try { data = JSON.parse(raw); } catch { data = { raw: raw.slice(0, 1000) }; }
      if (!upstream.ok) return res.status(upstream.status).json({ error: 'voice_create_failed', details: data });
      return res.status(200).json({
        ok: true,
        id: data.id,
        display_name: data.display_name || displayName,
        type: data.type,
        language_code: data.language_code || languageCode,
        expire_time: data.expire_time || null,
        usage: data.usage || null,
        sample_audio: data.sample_audio || null
      });
    }

    return res.status(405).json({ error: 'method_not_allowed' });
  } catch (error) {
    return res.status(502).json({ error: 'voices_endpoint_failed', details: String(error?.message || error).slice(0, 500) });
  }
}
