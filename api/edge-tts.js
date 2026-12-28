// Voz gratuita das aulas do Meu Inglês (sem gastar token do Gemini).
// pt-BR: Antonio (aprovado pelo Claudio). en-US: Aria.
// Usa o serviço de leitura em voz alta do Edge (gratuito, sem chave).
import { randomUUID } from 'node:crypto';
import WebSocket from 'ws';

const TRUSTED_CLIENT_TOKEN = '6A5AA1D4EAFF4E9FB37E23D68491D6F4';
const GEC_VERSION = '2-143.0.3650.75';

// Sec-MS-GEC v2 (mesmo algoritmo da biblioteca edge-tts atual).
const TOKEN = '6A5AA1D4EAFF4E9FB37E23D68491D6F4';
const INITIAL = [0x6A09E667,0xBB67AE85,0x3C6EF372,0xA54FF53A,0x510E527F,0x9B05688C,0x1F83D9AB,0x5BE0CD19];
const STATE0 = [0xFD9FBEA2,0x91243CE7,0xBE499094,0xCD2E1E0A,0x6C006F49,0x04BD35AB,0xFEB0A7E4,0x03EFFBD2];
const SCHEDULE = [0xEB24BF9E,0x1558691F,0xA0C09EE2,0x0CFA32BA,0xA622EE8C,0xD1DD9491,0xC0DD25A0,0xF9E70AB6,0xF0C31573,0x7058CE4E,0x7188E606,0x00E5AB33,0xD258B060,0x72766564];
const K = [0x428A2F98,0x71374491,0xB5C0FBCF,0xE9B5DBA5,0x3956C25B,0x59F111F1,0x923F82A4,0xAB1C5ED5,0xD807AA98,0x12835B01,0x243185BE,0x550C7DC3,0x72BE5D74,0x80DEB1FE,0x9BDC06A7,0xC19BF174,0xE49B69C1,0xEFBE4786,0x0FC19DC6,0x240CA1CC,0x2DE92C6F,0x4A7484AA,0x5CB0A9DC,0x76F988DA,0x983E5152,0xA831C66D,0xB00327C8,0xBF597FC7,0xC6E00BF3,0xD5A79147,0x06CA6351,0x14292967,0x27B70A85,0x2E1B2138,0x4D2C6DFC,0x53380D13,0x650A7354,0x766A0ABB,0x81C2C92E,0x92722C85,0xA2BFE8A1,0xA81A664B,0xC24B8B70,0xC76C51A3,0xD192E819,0xD6990624,0xF40E3585,0x106AA070,0x19A4C116,0x1E376C08,0x2748774C,0x34B0BCB5,0x391C0CB3,0x4ED8AA4A,0x5B9CCA4F,0x682E6FF3,0x748F82EE,0x78A5636F,0x84C87814,0x8CC70208,0x90BEFFFA,0xA4506CEB,0xBEF9A3F7,0xC67178F2];
const ADJ = 0xC9DC06A7;
const KB = [...K.slice(0,14), ADJ, ...K.slice(15)];
const SIG0_ADJ = 0x059C0B80, SIG1_ADJ = 0x000B92C0;
const CS64_COEF = [[0xE82E91B1,0xB32700D0],[0x44DE24C6,0x88DFF51D],[0x3BEB65BC,0x29514038],[0xC89C5933,0xB328CBDF],[0x8D1EC211,0xD405B4D5],[0x314EF5D5,0x26E55F3C],[0xE92491B1,0x607801C6],[0xF0A5B9D5,0x82B2C1FB],[0x06064CF3,0xFA51A3DA],[0xDA79FA60,0x207CC464],[0xBED20560,0x3C3C74F3],[0x89F9C9F8,0xD2D14B61],[0x35FA38C6,0xBB04A2C1],[0xCB49E3C6,0xC5626167]];
const CS64_FACTOR = 0x82893933, CS64_ADJ0 = 0xF2F90B1A, CS64_ADJ1 = 0x0B1A0000;
const M = 0xFFFFFFFF;
const u32 = x => x >>> 0;
const rol16 = v => u32((v << 16) | (v >>> 16));
const rotr = (v, n) => u32((v >>> n) | (v << (32 - n)));
const sigma0 = v => u32(rotr(v,7) ^ rotr(v,18) ^ (v >>> 3));
const sigma1 = v => u32(rotr(v,17) ^ rotr(v,19) ^ (v >>> 10));

function rounds(state, words, first = 0) {
  let [a,b,c,d,e,f,g,h] = state;
  const constants = first === 14 ? KB : K;
  for (let i = first; i < 64; i++) {
    const t1 = u32(h + u32(rotr(e,6) ^ rotr(e,11) ^ rotr(e,25)) + u32((e & f) ^ (~e & g)) + constants[i] + words[i]);
    const t2 = u32(u32(rotr(a,2) ^ rotr(a,13) ^ rotr(a,22)) + u32((a & b) ^ (a & c) ^ (b & c)));
    h = g; g = f; f = e; e = u32(d + t1); d = c; c = b; b = a; a = u32(t1 + t2);
  }
  return [a,b,c,d,e,f,g,h];
}
function expand(words, first = 16) {
  for (let i = first; i < 64; i++) {
    words.push(u32(sigma1(words[i-2]) + words[i-7] + sigma0(words[i-15]) + words[i-16]));
  }
}
function shaInit(data) {
  const words = new Array(14).fill(0);
  words.push((data[0] << 16) | (data[1] << 8) | data[2]);
  words.push(u32((data[3] << 24) | (data[4] << 16) | (data[5] << 8) | data[6]));
  for (let index = 16; index < 30; index++) {
    let value = SCHEDULE[index - 16];
    if (index - 2 >= 14) value = u32(value + (index === 16 ? u32(sigma1(words[index-2]) ^ SIG1_ADJ) : sigma1(words[index-2])));
    if (index - 7 >= 14) value = u32(value + words[index-7]);
    if (index - 15 >= 14) value = u32(value + (index === 29 ? u32(sigma0(words[index-15]) ^ SIG0_ADJ) : sigma0(words[index-15])));
    words.push(u32(value));
  }
  words.push(u32(sigma1(words[28]) + words[23] + sigma0(words[15]) + words[14] + ADJ - K[14]));
  expand(words, 31);
  const working = rounds(STATE0, words, 14);
  return INITIAL.map((x, i) => u32(x + working[i]));
}
function shaDigest(data) {
  const length = 57 + data.length;
  const rest = [...data.slice(7), 0x80];
  while ((rest.length % 64) !== 56) rest.push(0);
  const bits = length * 8;
  for (let i = 7; i >= 0; i--) rest.push(Math.floor(bits / 2 ** (8 * i)) % 256);
  let state = shaInit(data.slice(0, 7));
  for (let off = 0; off < rest.length; off += 64) {
    const words = [];
    for (let i = 0; i < 16; i++) {
      const j = off + i * 4;
      words.push(u32((rest[j] << 24) | (rest[j+1] << 16) | (rest[j+2] << 8) | rest[j+3]));
    }
    expand(words);
    const working = rounds(state, words);
    state = state.map((x, i) => u32(x + working[i]));
  }
  const out = [];
  for (const w of state) out.push((w >>> 24) & 255, (w >>> 16) & 255, (w >>> 8) & 255, w & 255);
  return out;
}
function wordsLeEven(data) {
  const padded = [...data];
  while (padded.length % 4) padded.push(0);
  const words = [];
  for (let i = 0; i < padded.length; i += 4) {
    words.push(u32(padded[i] | (padded[i+1] << 8) | (padded[i+2] << 16) | (padded[i+3] << 24)));
  }
  if (words.length % 2) words.push(0);
  return words;
}
const mul32 = (a, b) => Math.imul(a | 0, b | 0) >>> 0;
function cs64Digest(data, digest) {
  let keyA = u32(digest[0] | (digest[1] << 8) | (digest[2] << 16) | (digest[3] << 24)) | 1;
  let keyB = u32(digest[4] | (digest[5] << 8) | (digest[6] << 16) | (digest[7] << 24)) | 1;
  keyA = u32(keyA); keyB = u32(keyB);
  const factors = [mul32(keyA, CS64_FACTOR), mul32(keyB, CS64_FACTOR)];
  const terms = CS64_COEF.map(([coef], i) => mul32(coef, factors[i % 2]));
  const offsets = CS64_COEF.map(([, off]) => off);
  wordsLeEven([0, ...data]).forEach((word, index) => {
    let term = mul32(word, index % 2 === 0 ? keyA : keyB);
    let offset = mul32(rol16(word), index % 2 === 0 ? 0xEF0569FB : 0xC31713DB);
    if (index === 0) {
      term = u32(term + mul32(CS64_ADJ0, factors[0]));
      offset = u32(offset + CS64_ADJ1);
    }
    terms.push(u32(term));
    offsets.push(u32(offset));
  });
  let swapAcc = 0, swapLast = 0, state = 0, acc = 0;
  for (let index = 0; index < terms.length; index += 2) {
    const x = terms[index], y = terms[index + 1];
    let t = rol16(u32(offsets[index] + x));
    let q = mul32(t, 0x76F50F34);
    swapAcc = u32(swapAcc + u32(mul32(rol16(q), 0xC3EFEA97) + q));
    t = rol16(u32(offsets[index + 1] + y));
    q = mul32(t, 0x1881CE3C);
    swapLast = u32(mul32(rol16(q), 0x35BD1EC9) + q);
    swapAcc = u32(swapAcc + swapLast);
    state = u32(mul32(state, keyA) + x);
    state = mul32(rol16(state), 0xCF98B111);
    state = mul32(rol16(state), 0x87085B9F);
    state = mul32(rol16(state), 0x12CEB96D);
    state = mul32(rol16(state), 0x257E1D83);
    acc = u32(acc + state);
    t = u32(mul32(state, keyB) + y);
    t = mul32(rol16(t), 0xA27416F5);
    t = mul32(rol16(t), 0xD38396FF);
    state = mul32(rol16(mul32(rol16(t), 0x7C932B89)), 0xBFA49F69);
    acc = u32(acc + state);
  }
  return [u32(swapLast ^ state), u32(swapAcc ^ acc)];
}
function secMsGecV2(unixSeconds = Date.now() / 1000) {
  let ticks = unixSeconds + 11644473600;
  ticks -= ticks % 300;
  ticks *= 1e7;
  const str = `${Math.round(ticks)}${TOKEN}`;
  const data = [...str].map(c => c.charCodeAt(0));
  const digest = shaDigest(data);
  const [w0, w1] = cs64Digest(data, digest);
  const le = w => [w & 255, (w >>> 8) & 255, (w >>> 16) & 255, (w >>> 24) & 255]
    .map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  const sha = digest.map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  return `${le(w0)}${le(w1)}-${sha}`;
}

const VOICES = {
  'pt-BR': 'pt-BR-AntonioNeural',
  'en-US': 'en-US-AriaNeural'
};
/* v203 LIBRIA: diálogo com duas vozes. Só estas vozes gratuitas do Edge;
   pedido sem voice (Meu Inglês/Spot) continua Antonio/Aria. */
const ALLOWED_VOICES = new Set([
  'pt-BR-AntonioNeural', 'pt-BR-FranciscaNeural', 'pt-BR-DonatoNeural', 'pt-BR-ThalitaNeural',
  'en-US-AriaNeural', 'en-US-ChristopherNeural', 'en-US-GuyNeural', 'en-US-JennyNeural'
]);


function escapeXml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/* Prosody opcional (emoção do LIBRIA v201): rate/volume em %, pitch em Hz.
   Sem prosody no pedido, continua +0/+0/+0 — Meu Inglês e Spot intactos. */
function clampProsody(prosody) {
  const num = (v, min, max) => {
    const n = Math.round(Number(v) || 0);
    return Math.max(min, Math.min(max, n));
  };
  const p = prosody && typeof prosody === 'object' ? prosody : {};
  return {
    rate: num(p.rate, -35, 35),
    pitch: num(p.pitch, -40, 40),
    volume: num(p.volume, -50, 50)
  };
}
const signed = n => (n >= 0 ? '+' : '') + n;

function synthesize(text, voice, lang, prosody) {
  const pro = clampProsody(prosody);
  return new Promise((resolve, reject) => {
    const url =
      'wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1' +
      `?TrustedClientToken=${TRUSTED_CLIENT_TOKEN}` +
      `&Sec-MS-GEC=${secMsGecV2()}` +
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
        `<voice name='${voice}'><prosody pitch='${signed(pro.pitch)}Hz' rate='${signed(pro.rate)}%' volume='${signed(pro.volume)}%'>${escapeXml(text)}</prosody></voice></speak>`;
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
  const voice = ALLOWED_VOICES.has(body?.voice) ? body.voice : VOICES[lang];

  try {
    const mp3 = await synthesize(text, voice, lang, body?.prosody);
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
