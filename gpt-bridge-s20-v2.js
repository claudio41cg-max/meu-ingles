(()=>{
'use strict';

/* Professor de volta (2026-12-16): o servidor antigo (Railway/Turbo no celular)
   saiu do ar e a conversa ficava presa no login dele. Agora o cérebro do
   professor é o endpoint já vivo no Netlify (Groq gpt-oss, com reserva
   Gemini no servidor). Sem login, sem senha e sem chave no aparelho:
   a chave fica só no servidor. O nome do arquivo foi mantido para não
   quebrar o cache/PWA de quem já tem o app instalado. */
const CHAT='https://meu-ingles-claudio.netlify.app/api/groq-chat';
const TIMEOUT_MS=30000;

async function ask(payload){
  const ctrl=typeof AbortController==='function'?new AbortController():null;
  const timer=ctrl?setTimeout(()=>ctrl.abort(),TIMEOUT_MS):null;
  let r;
  try{
    r=await fetch(CHAT,{
      method:'POST',
      headers:{'content-type':'application/json'},
      body:JSON.stringify(payload||{}),
      ...(ctrl?{signal:ctrl.signal}:{})
    });
  }catch(e){
    if(e&&e.name==='AbortError')throw new Error('O professor demorou para responder. Tente de novo.');
    throw new Error('Não consegui falar com o professor agora. Confira a internet e tente de novo.');
  }finally{
    if(timer)clearTimeout(timer);
  }
  const d=await r.json().catch(()=>({}));
  if(!r.ok)throw new Error(d.error||d.message||'O professor não respondeu agora. Tente novamente em alguns segundos.');
  const reply_pt=String(d.reply_pt||'').trim();
  const reply_en=String(d.reply_en||'').trim();
  if(!reply_pt&&!reply_en)throw new Error('O professor encerrou sem retornar uma resposta.');
  return {
    reply_pt,
    reply_en,
    verdict:String(d.verdict||'conversation'),
    provider:String(d.provider||'Professor online')
  };
}

window.meuInglesGptAsk=ask;
/* O modo "ao vivo" antigo dependia do servidor que saiu do ar. Falhar rápido
   (sem tela de login) deixa a conversa cair para o modo por turnos:
   microfone/texto -> cérebro no Netlify -> voz. */
window.meuInglesTurboAuth=async()=>{throw new Error('Professor ao vivo indisponível; usando conversa por voz e texto.');};
window.meuInglesTurboBase='';
window.meuInglesGptReset=()=>{};
window.meuInglesGptLogout=()=>{};
})();
