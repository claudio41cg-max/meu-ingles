// Spot TTS + contador de custo (igual ao espírito do ai-cost do Meu Inglês).
// Gera locução com voz customizada (voice_...) no Gemini 3.8 Flash-Lite TTS,
// registra cada geração (tokens, segundos, custo estimado) e devolve o
// acumulado do dia/mês. Protegido pelo mesmo segredo de administrador das
// vozes (hash SHA-256 no código; VOICE_ADMIN_SECRET na Vercel tem prioridade).
// A chave Gemini fica só no servidor. Grátis primeiro: se a chave estiver no
// nível gratuito, o Google usa a cota gratuita e devolve 429 ao acabar (sem
// cobrar); se estiver no nível pago, cobra por uso desde o primeiro token.
// O contador mostra sempre o VALOR estimado, grátis ou pago.
import { createHash, timingSafeEqual, randomUUID } from 'node:crypto';
import { put, get, list } from '@vercel/blob';

const ADMIN_SECRET_SHA256 = '84a89b193290c38330a885d895802b5c67c0ef54ce7f6e9acca499b34d17e2a2';
const MODEL = 'gemini-3.8-flash-lite-tts';
const USD_BRL = 5.4; // aproximação para exibição; ajustar quando quiser

// Preços oficiais Gemini API (Standard, por 1M tokens). Áudio = 25 tokens/s.
// Até 31/12/2026: texto US$ 0,50, áudio Lite US$ 6 / Flash US$ 9.
// A partir de 01/01/2027 dobra: texto US$ 1,00, áudio Lite US$ 12 / Flash US$ 18.
function prices(now = new Date()) {
  const doubled = now >= new Date('2027-01-01T00:00:00Z');
  return {
    textInPerM: doubled ? 1.0 : 0.5,
    audioOutPerM: doubled ? 12.0 : 6.0,
    audioTokensPerSecond: 25,
    doubled,
  };
}
function costUsd({ inputTokens = 0, outputTokens = 0, seconds = 0 }, now = new Date()) {
  const p = prices(now);
  const out = outputTokens || Math.round(seconds * p.audioTokensPerSecond);
  return (inputTokens * p.textInPerM + out * p.audioOutPerM) / 1e6;
}

function authorized(req) {
  const provided = String(req.headers['x-voice-admin'] || '');
  if (!provided) return false;
  const envSecret = String(process.env.VOICE_ADMIN_SECRET || '').trim();
  if (envSecret) {
    const a = Buffer.from(provided), b = Buffer.from(envSecret);
    return a.length === b.length && timingSafeEqual(a, b);
  }
  const hash = createHash('sha256').update(provided).digest('hex');
  const a = Buffer.from(hash), b = Buffer.from(ADMIN_SECRET_SHA256);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function recordEvent(event) {
  const pathname = `spot-usage/events/${event.ts}-${randomUUID()}.json`;
  await put(pathname, JSON.stringify(event), {
    access: 'public', addRandomSuffix: false, contentType: 'application/json',
  });
}

async function readEvents(limit = 1000) {
  const { blobs } = await list({ prefix: 'spot-usage/events/', limit });
  const events = [];
  for (const blob of blobs) {
    try {
      const hit = await get(blob.pathname, { access: 'public' });
      if (!hit?.stream) continue;
      events.push(JSON.parse(await new Response(hit.stream).text()));
    } catch { /* ignora registro ilegível */ }
  }
  return events.sort((a, b) => a.ts - b.ts);
}

function summarize(events, now = new Date()) {
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const sum = arr => arr.reduce((s, e) => ({
    generations: s.generations + 1,
    seconds: s.seconds + (Number(e.seconds) || 0),
    tokens: s.tokens + (Number(e.tokens) || 0),
    cost_usd: s.cost_usd + (Number(e.cost_usd) || 0),
  }), { generations: 0, seconds: 0, tokens: 0, cost_usd: 0 });
  const today = sum(events.filter(e => e.ts >= dayStart));
  const month = sum(events.filter(e => e.ts >= monthStart));
  const total = sum(events);
  for (const s of [today, month, total]) {
    s.seconds = Math.round(s.seconds * 10) / 10;
    s.cost_brl = Math.round(s.cost_usd * USD_BRL * 10000) / 10000;
    s.cost_usd = Math.round(s.cost_usd * 1e6) / 1e6;
  }
  const p = prices(now);
  return {
    today, month, total,
    pricing: {
      model: MODEL, ...p, usd_brl: USD_BRL,
      per_second_usd: costUsd({ seconds: 1 }, now),
      examples: [15, 30, 60].map(seconds => ({
        seconds,
        cost_usd: Math.round(costUsd({ seconds }, now) * 1e6) / 1e6,
        cost_brl: Math.round(costUsd({ seconds }, now) * USD_BRL * 10000) / 10000,
      })),
    },
    note: 'Valor estimado. No nível gratuito o Google consome a cota e não cobra; ao acabar a cota devolve 429. No nível pago cobra por uso desde o primeiro token.',
  };
}

function parseUsage(data) {
  const u = data?.usageMetadata || data?.usage_metadata || data?.usage || {};
  const input = Number(u.promptTokenCount ?? u.prompt_token_count ?? u.input_tokens ?? u.inputTokens) || 0;
  const output = Number(u.candidatesTokenCount ?? u.candidates_token_count ?? u.output_tokens ?? u.outputTokens) || 0;
  const total = Number(u.totalTokenCount ?? u.total_token_count ?? u.total_tokens ?? u.totalTokens) || (input + output);
  return { input, output, total };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET' && req.query?.ping === '1') {
    return res.status(200).json({ ok: true, endpoint: 'spot-tts', version: 1, model: MODEL });
  }
  if (!authorized(req)) return res.status(401).json({ error: 'unauthorized' });

  try {
    if (req.method === 'GET') {
      const events = await readEvents();
      return res.status(200).json({ ok: true, ...summarize(events), recent: events.slice(-20).reverse() });
    }
    if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' });

    const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) return res.status(503).json({ error: 'gemini_not_configured' });

    const body = req.body || {};
    // Registro manual/semente de gerações já feitas (protegido pelo mesmo segredo).
    if (body.action === 'record') {
      const now = new Date();
      const seconds = Math.max(0, Number(body.seconds) || 0);
      const event = {
        ts: Number(body.ts) || now.getTime(), kind: String(body.kind || 'manual').slice(0, 40),
        model: MODEL, voice: String(body.voice || '').slice(0, 80),
        chars: Number(body.chars) || 0, seconds,
        input_tokens: Number(body.input_tokens) || 0,
        output_tokens: Number(body.output_tokens) || 0,
        tokens: Number(body.tokens) || 0,
        cost_usd: Number(body.cost_usd) || Math.round(costUsd({ seconds }, now) * 1e6) / 1e6,
      };
      await recordEvent(event);
      return res.status(200).json({ ok: true, recorded: event, summary: summarize(await readEvents(), now) });
    }
    const text = String(body.text || '').trim().slice(0, 2000);
    const voice = String(body.voice || '').trim();
    const style = String(body.style || 'Locução comercial brasileira animada e potente').slice(0, 500);
    if (!text) return res.status(400).json({ error: 'empty_text' });
    if (!/^voice_[A-Za-z0-9_-]{6,80}$/.test(voice)) {
      return res.status(400).json({ error: 'custom_voice_required' });
    }

    const upstream = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST',
      headers: { 'x-goog-api-key': apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: MODEL,
        input: [{ type: 'user_input', content: [{ type: 'text', text,
          annotations: [{ type: 'speech_metadata', style }] }] }],
        response_format: { type: 'audio', mime_type: 'audio/l16', sample_rate: 24000 },
        generation_config: { speech_config: [{ voice }] },
      }),
    });
    const raw = await upstream.text();
    if (!upstream.ok) {
      // 429 = cota gratuita/limite atingido: não cobra, só espera.
      return res.status(upstream.status).json({
        error: upstream.status === 429 ? 'gemini_rate_limited' : 'gemini_tts_failed',
        details: raw.slice(0, 800),
      });
    }
    let data;
    try { data = JSON.parse(raw); } catch { return res.status(502).json({ error: 'invalid_gemini_json' }); }
    const stepAudio = Array.isArray(data?.steps)
      ? data.steps.filter(s => s?.type === 'model_output')
          .flatMap(s => Array.isArray(s?.content) ? s.content : [])
          .filter(i => i?.type === 'audio' && i?.data).pop()
      : null;
    const audio = stepAudio?.data || data?.output_audio?.data || '';
    if (!audio) return res.status(502).json({ error: 'gemini_no_audio' });
    const sampleRate = Number(stepAudio?.sample_rate || stepAudio?.sampleRate) || 24000;
    const seconds = (Math.floor(audio.length * 3 / 4)) / (2 * sampleRate);
    const usage = parseUsage(data);
    const now = new Date();
    const event = {
      ts: now.getTime(), kind: 'spot-tts', model: MODEL, voice,
      chars: text.length, seconds: Math.round(seconds * 10) / 10,
      input_tokens: usage.input, output_tokens: usage.output,
      tokens: usage.total || Math.round(seconds * 25),
      cost_usd: Math.round(costUsd({ inputTokens: usage.input, outputTokens: usage.output, seconds }, now) * 1e6) / 1e6,
    };
    let recorded = true;
    try { await recordEvent(event); } catch (e) { recorded = false; event.record_error = String(e?.message || e).slice(0,200); }
    let summary = null;
    try { summary = summarize(await readEvents(), now); } catch { /* contador é bônus */ }
    return res.status(200).json({
      ok: true, audio, mime: 'audio/L16;codec=pcm;rate=' + sampleRate,
      sample_rate: sampleRate, model: MODEL, voice,
      usage: { ...event, cost_brl: Math.round(event.cost_usd * USD_BRL * 10000) / 10000, recorded },
      summary,
    });
  } catch (error) {
    return res.status(502).json({ error: 'spot_tts_failed', details: String(error?.message || error).slice(0, 500) });
  }
}
