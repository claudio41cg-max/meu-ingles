// Voz gratuita das aulas do Meu Inglês (sem gastar token do Gemini).
// pt-BR: Antonio (aprovado pelo Claudio). en-US: Aria.
// Usa o serviço de leitura em voz alta do Edge (gratuito, sem chave).
import { createHash, randomUUID } from 'node:crypto';
import WebSocket from 'ws';

const TRUSTED_CLIENT_TOKEN = '6A5AA1D4EAFF4E9FB37E23D68491D6F4';
const GEC_VERSION = '2-143.0.3650.75';

const VOICES = {
  'pt-BR': 'pt-BR-AntonioNeural',
  'en-US': 'en-US-AriaNeural'
};

function secMsGec() {
  // Ticks do Windows (100ns desde 1601), arredondado para 5 minutos.
  let ticks = BigInt(Date.now()) * 10000n + 116444736000000000n;
  ticks -= ticks % 3000000000n;
  return createHash('sha256')
    .update(`${ticks}${TRUSTED_CLIENT_TOKEN}`)
    .digest('hex')
    .toUpperCase();
}

function escapeXml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function synthesize(text, voice, lang) {
  return new Promise((resolve, reject) => {
    const url =
      'wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1' +
      `?TrustedClientToken=${TRUSTED_CLIENT_TOKEN}` +
      `&Sec-MS-GEC=${secMsGec()}` +
      `&Sec-MS-GEC-Version=${GEC_VERSION}` +
      `&ConnectionId=${randomUUID().replace(/-/g, '')}`;
    const ws = new WebSocket(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0',
        'Accept-Encoding': 'gzip, deflate, br, zstd',
        'Accept-Language': 'en-US,en;q=0.9',
        'Pragma': 'no-cache',
        'Cache-Control': 'no-cache',
        'Origin': 'chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold',
        'Cookie': `muid=${randomUUID().replace(/-/g, '').toUpperCase()};`
      }
    });
    const chunks = [];
    let settled = false;
    const timer = setTimeout(() => finish(new Error('edge_tts_timeout')), 20000);
    function finish(err, buf) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { ws.close(); } catch {}
      if (err) reject(err);
      else resolve(buf);
    }
    ws.on('open', () => {
      const ts = new Date().toISOString();
      ws.send(
        `X-Timestamp:${ts}\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n` +
          JSON.stringify({
            context: {
              synthesis: {
                audio: {
                  metadataoptions: { sentenceBoundaryEnabled: false, wordBoundaryEnabled: false },
                  outputFormat: 'audio-24khz-48kbitrate-mono-mp3'
                }
              }
            }
          })
      );
      const ssml =
        `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='${lang}'>` +
        `<voice name='${voice}'><prosody pitch='+0Hz' rate='+0%' volume='+0%'>${escapeXml(text)}</prosody></voice></speak>`;
      ws.send(
        `X-RequestId:${randomUUID().replace(/-/g, '')}\r\nContent-Type:application/ssml+xml\r\n` +
          `X-Timestamp:${ts}Z\r\nPath:ssml\r\n\r\n${ssml}`
      );
    });
    ws.on('message', (data, isBinary) => {
      if (!isBinary) {
        if (data.toString('utf8').includes('Path:turn.end')) {
          const buf = Buffer.concat(chunks);
          if (!buf.length) finish(new Error('edge_tts_empty'));
          else finish(null, buf);
        }
        return;
      }
      const buf = Buffer.from(data);
      if (buf.length < 2) return;
      const headerLen = buf.readUInt16BE(0);
      const header = buf.subarray(2, 2 + headerLen).toString('utf8');
      if (header.includes('Path:audio')) chunks.push(buf.subarray(2 + headerLen));
    });
    ws.on('error', () => finish(new Error('edge_tts_ws_error')));
    ws.on('close', () => {
      if (!settled) {
        const buf = Buffer.concat(chunks);
        if (buf.length) finish(null, buf);
        else finish(new Error('edge_tts_closed'));
      }
    });
  });
}

export default async function handler(req, res) {
  const allowedOrigins = new Set([
    'https://claudio41cg-max.github.io',
    'https://meu-ingles-claudio.netlify.app'
  ]);
  const origin = req.headers.origin || '';
  const allowOrigin = allowedOrigins.has(origin) ? origin : 'null';
  res.setHeader('Access-Control-Allow-Origin', allowOrigin);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' });

  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { body = {}; }
  }
  const text = String(body?.text || '').trim().slice(0, 1200);
  if (!text) return res.status(400).json({ error: 'text_required' });
  const lang = String(body?.lang || 'pt-BR').toLowerCase().startsWith('en') ? 'en-US' : 'pt-BR';
  const voice = VOICES[lang];

  try {
    const mp3 = await synthesize(text, voice, lang);
    return res.status(200).json({
      audio: mp3.toString('base64'),
      format: 'mp3',
      voice,
      lang,
      model: 'edge-tts-gratis',
      cost_usd: 0
    });
  } catch (e) {
    console.warn('edge-tts failed', String(e?.message || e));
    return res.status(502).json({ error: 'edge_tts_unavailable', message: 'Voz gratuita indisponível no momento.' });
  }
}
