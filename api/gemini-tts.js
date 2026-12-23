import { createHash } from 'node:crypto';
import { get, put } from '@vercel/blob';

const CENTRAL_CACHE_VERSION='tts-v1';
function centralCachePath({text,lang,voice,style,model}){
  const raw=JSON.stringify([CENTRAL_CACHE_VERSION,model,voice,lang,style,text]);
  const hash=createHash('sha256').update(raw).digest('hex');
  return `tts-cache/${hash}.json`;
}
async function readCentralCache(pathname){
  try{
    const hit=await get(pathname,{access:'public'});
    if(!hit||hit.statusCode!==200||!hit.stream)return null;
    const raw=await new Response(hit.stream).text();
    const data=JSON.parse(raw);
    if(!data?.audio)return null;
    return {...data,cache_source:'server'};
  }catch(error){
    console.warn('tts central cache read failed',String(error?.message||error));
    return null;
  }
}
async function writeCentralCache(pathname,data){
  try{
    await put(pathname,JSON.stringify({...data,cached_at:new Date().toISOString()}),{
      access:'public',
      addRandomSuffix:false,
      allowOverwrite:true,
      contentType:'application/json',
      cacheControlMaxAge:31536000
    });
    return true;
  }catch(error){
    console.warn('tts central cache write failed',String(error?.message||error));
    return false;
  }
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

  const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return res.status(503).json({ error: 'gemini_not_configured' });

  const DEFAULT_MODEL = 'gemini-3.8-flash-lite-tts';
  const supportedModels = new Set(['gemini-2.5-flash-preview-tts','gemini-3.8-flash-lite-tts']);
  const supportedVoices = new Set([
    'Zephyr','Puck','Charon','Kore','Fenrir','Leda','Orus','Aoede','Callirrhoe','Autonoe',
    'Enceladus','Iapetus','Umbriel','Algieba','Despina','Erinome','Algenib','Rasalgethi',
    'Laomedeia','Achernar','Alnilam','Schedar','Gacrux','Pulcherrima','Achird',
    'Zubenelgenubi','Vindemiatrix','Sadachbia','Sadaltager','Sulafat'
  ]);

  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

  const sampleRateFromMime = (mime = '') => {
    const m = String(mime).match(/rate=(\d+)/i);
    return m ? Number(m[1]) || 24000 : 24000;
  };

  const retrySecondsFrom = raw => {
    const s = String(raw || '');
    const m1 = s.match(/retryDelay[\\\"']?\s*[:=]\s*[\\\"']?(\d+(?:\.\d+)?)s/i);
    const m2 = s.match(/retry in\s+(\d+(?:\.\d+)?)s/i);
    const n = Number((m1 || m2)?.[1] || 0);
    return Number.isFinite(n) && n > 0 ? Math.ceil(n) : 15;
  };

  async function generate25(text, voice, lang, style) {
    const instruction = lang === 'pt-BR'
      ? `Fale apenas em português brasileiro. Soe como uma pessoa conversando cara a cara, com ritmo natural, pequenas pausas e entonação espontânea. Não use voz de locutor, assistente virtual ou robô. ${style}\n\nDiga somente isto: ${text}`
      : `Speak only in natural American English for a complete beginner. Use clear pronunciation, warm human rhythm and small natural pauses. Do not sound like an announcer, screen reader or robot. ${style}\n\nSay only this: ${text}`;

    const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent', {
      method: 'POST',
      headers: {
        'x-goog-api-key': apiKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: instruction }] }],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            languageCode: lang,
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: voice }
            }
          }
        }
      })
    });

    const raw = await response.text();
    if (!response.ok) {
      const err = new Error(`gemini-2.5-flash-preview-tts_${response.status}:${raw.slice(0, 500)}`);
      err.statusCode = response.status;
      if (response.status === 429) err.retryAfter = retrySecondsFrom(raw);
      throw err;
    }

    let data;
    try { data = JSON.parse(raw); } catch { throw new Error('invalid_gemini_json'); }
    const part = data?.candidates?.[0]?.content?.parts?.find(p => p?.inlineData?.data);
    if (!part?.inlineData?.data) throw new Error('gemini_no_audio');

    const mime = part.inlineData.mimeType || 'audio/L16;codec=pcm;rate=24000';
    return {
      audio: part.inlineData.data,
      mime,
      sample_rate: sampleRateFromMime(mime),
      model: 'gemini-2.5-flash-preview-tts',
      protocol: 'generateContent',
      provider: 'Gemini',
      voice,
      usageMetadata: data?.usageMetadata || null
    };
  }

  async function generate38(text, voice, style) {
    const response = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST',
      headers: {
        'x-goog-api-key': apiKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: 'gemini-3.8-flash-lite-tts',
        input: [{
          type: 'user_input',
          content: [{
            type: 'text',
            text,
            annotations: [{
              type: 'speech_metadata',
              style: String(style || 'natural').trim()
            }]
          }]
        }],
        response_format: {
          type: 'audio',
          mime_type: 'audio/l16',
          sample_rate: 24000
        },
        generation_config: {
          speech_config: [{ voice }]
        }
      })
    });

    const raw = await response.text();
    if (!response.ok) {
      const err = new Error(`gemini-3.8-flash-lite-tts_${response.status}:${raw.slice(0, 500)}`);
      err.statusCode = response.status;
      if (response.status === 429) err.retryAfter = retrySecondsFrom(raw);
      throw err;
    }

    let data;
    try { data = JSON.parse(raw); } catch { throw new Error('invalid_gemini_38_json'); }

    // REST Interactions retorna o áudio em steps[].content[].data.
    // Mantemos também as propriedades de conveniência para compatibilidade.
    const stepAudio = Array.isArray(data?.steps)
      ? data.steps
          .filter(step => step?.type === 'model_output')
          .flatMap(step => Array.isArray(step?.content) ? step.content : [])
          .filter(item => item?.type === 'audio' && item?.data)
          .pop()
      : null;
    const out = data?.output_audio || data?.outputAudio || data?.interaction?.output_audio || data?.interaction?.outputAudio;
    const audio = stepAudio?.data || out?.data || out?.audio?.data || '';
    if (!audio) throw new Error('gemini_38_no_audio');

    const mime = stepAudio?.mime_type || stepAudio?.mimeType ||
      out?.mime_type || out?.mimeType || out?.audio?.mime_type || out?.audio?.mimeType ||
      'audio/L16;codec=pcm;rate=24000';
    const sampleRate = Number(
      stepAudio?.sample_rate || stepAudio?.sampleRate ||
      out?.sample_rate || out?.sampleRate || out?.audio?.sample_rate || out?.audio?.sampleRate
    ) || sampleRateFromMime(mime) || 24000;

    return {
      audio,
      mime,
      sample_rate: sampleRate,
      model: 'gemini-3.8-flash-lite-tts',
      protocol: 'interactions',
      provider: 'Gemini',
      voice,
      usageMetadata: data?.usageMetadata || data?.usage_metadata || data?.usage || null
    };
  }

  async function generate(text, voice, lang, style, model = DEFAULT_MODEL) {
    if (model === 'gemini-3.8-flash-lite-tts') return generate38(text, voice, style);
    return generate25(text, voice, lang, style);
  }

  if (req.method === 'GET') {
    if (req.query?.diagnostic !== '1') {
      return res.status(200).json({
        ok: true,
        provider: 'Gemini',
        model: DEFAULT_MODEL,
        key_configured: true,
        tts_api: 'generateContent',
        default_voice: 'Puck'
      });
    }

    try {
      const diagModel = supportedModels.has(String(req.query?.model||'')) ? String(req.query.model) : DEFAULT_MODEL;
      const out = await generate('Hello, this is a Gemini voice test.', 'Puck', 'en-US', 'Natural and conversational.', diagModel);
      return res.status(200).json({
        ok: true,
        diagnostic: true,
        provider: out.provider,
        model: out.model,
        protocol: out.protocol,
        voice: out.voice,
        sample_rate: out.sample_rate,
        audio_received: !!out.audio
      });
    } catch (error) {
      if (Number(error?.statusCode) === 429) {
        const retryAfter = Number(error?.retryAfter) || 15;
        res.setHeader('Retry-After', String(retryAfter));
        return res.status(429).json({
          ok: false,
          diagnostic: true,
          error: 'gemini_rate_limited',
          retry_after_seconds: retryAfter,
          message: `Limite gratuito temporário do Gemini TTS. Tente novamente em ${retryAfter} segundos.`
        });
      }
      return res.status(502).json({
        ok: false,
        diagnostic: true,
        error: 'gemini_tts_diagnostic_failed',
        details: String(error?.message || error).slice(0, 1000)
      });
    }
  }

  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' });
  if (!allowedOrigins.has(origin)) return res.status(403).json({ error: 'origin_not_allowed' });

  const body = req.body || {};
  const text = String(body.text || '').trim().slice(0, 2000);
  if (!text) return res.status(400).json({ error: 'empty_text' });

  const lang = String(body.lang || 'pt-BR').toLowerCase().startsWith('en') ? 'en-US' : 'pt-BR';
  const requestedVoice = String(body.voice || 'Puck').trim();
  // Voz customizada criada na Voices API (voice_...) passa direto; as 30
  // vozes prontas continuam valendo para as aulas.
  const isCustomVoice = /^voice_[A-Za-z0-9_-]{6,80}$/.test(requestedVoice);
  const voice = (supportedVoices.has(requestedVoice) || isCustomVoice) ? requestedVoice : 'Puck';
  const style = String(body.style || 'natural').slice(0, 320);
  const requestedModel = String(body.model || DEFAULT_MODEL).trim();
  // Voz customizada só existe nos modelos 3.8; nunca cair no 2.5 com ela.
  const model = isCustomVoice
    ? 'gemini-3.8-flash-lite-tts'
    : (supportedModels.has(requestedModel) ? requestedModel : DEFAULT_MODEL);
  const cachePath = centralCachePath({ text, lang, voice, style, model });

  const cached = await readCentralCache(cachePath);
  if (cached) {
    res.setHeader('X-Meu-Ingles-TTS-Cache', 'HIT');
    return res.status(200).json({ ok: true, ...cached, cache_source: 'server' });
  }

  try {
    const out = await generate(text, voice, lang, style, model);
    await writeCentralCache(cachePath, out);
    res.setHeader('X-Meu-Ingles-TTS-Cache', 'MISS');
    return res.status(200).json({ ok: true, ...out, cache_source: 'generated' });
  } catch (error) {
    const retryErrors = [String(error?.message || error)];

    // Se o modelo principal estiver sem quota, tenta o outro modelo TTS permitido
    // antes de devolver 429 ao aplicativo.
    if (Number(error?.statusCode) === 429 && !isCustomVoice) {
      const alternateModel = model === 'gemini-3.8-flash-lite-tts'
        ? 'gemini-2.5-flash-preview-tts'
        : 'gemini-3.8-flash-lite-tts';
      try {
        await sleep(250);
        const out = await generate(text, voice, lang, style, alternateModel);
        await writeCentralCache(cachePath, out);
        res.setHeader('X-Meu-Ingles-TTS-Cache', 'MISS');
        return res.status(200).json({
          ok: true,
          ...out,
          cache_source: 'generated',
          recovered: true,
          fallback_model: alternateModel,
          requested_model: model
        });
      } catch (alternateError) {
        retryErrors.push(String(alternateError?.message || alternateError));
        if (Number(alternateError?.statusCode) === 429) {
          const retryAfter = Math.max(
            Number(error?.retryAfter) || 0,
            Number(alternateError?.retryAfter) || 0,
            15
          );
          res.setHeader('Retry-After', String(retryAfter));
          return res.status(429).json({
            error: 'gemini_rate_limited',
            retry_after_seconds: retryAfter,
            message: `Os modelos Gemini TTS disponíveis atingiram o limite temporário. Tente novamente em ${retryAfter} segundos.`,
            details: retryErrors.slice(-2).join(' | ').slice(0, 1200)
          });
        }
      }
    }

    // Falhas 5xx/transitórias: tenta de novo com vozes conhecidas.
    // Voz customizada nunca é trocada por voz pronta em silêncio.
    const fallbackVoices = isCustomVoice ? [voice] : [...new Set([voice, 'Aoede', 'Puck'])];
    for (const fallbackVoice of fallbackVoices) {
      try {
        await sleep(450);
        const out = await generate(
          text,
          fallbackVoice,
          lang,
          lang === 'en-US'
            ? 'Clear, natural American English pronunciation. Say only the requested text.'
            : 'Português brasileiro natural e claro. Diga somente o texto solicitado.',
          model
        );
        await writeCentralCache(cachePath, out);
        res.setHeader('X-Meu-Ingles-TTS-Cache', 'MISS');
        return res.status(200).json({
          ok: true,
          ...out,
          cache_source: 'generated',
          recovered: true,
          requested_voice: voice
        });
      } catch (retryError) {
        retryErrors.push(String(retryError?.message || retryError));
      }
    }

    return res.status(502).json({
      error: 'gemini_tts_error',
      message: 'Falha temporária ao gerar o áudio. Toque em Ouvir novamente.',
      details: retryErrors.slice(-4).join(' | ').slice(0, 1600)
    });
  }
}
