'use strict';
/* Regressão "professor de volta": a conversa não pode voltar a depender do
   servidor antigo (Railway/Turbo) nem de login, e a voz remota precisa de
   timeout curto para cair na voz do aparelho sem ficar muda. */
const assert=require('assert');
const fs=require('fs');
const path=require('path');
const vm=require('vm');
const root=path.join(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');

(async()=>{
  // 1) Ponte do professor chama o cérebro vivo, sem Railway/login/senha.
  const bridge=read('gpt-bridge-s20-v2.js');
  const bridgeCode=bridge.replace(/\/\*[\s\S]*?\*\//g,'');
  assert(!/railway|panel-login|gptTurboPass|__turbo/i.test(bridgeCode),'ponte ainda depende do servidor antigo/login');
  assert(bridge.includes('meu-ingles-claudio.netlify.app/api/groq-chat'),'ponte não aponta para o cérebro vivo');

  let called=null;
  const sandbox={
    window:{},
    AbortController,
    setTimeout,clearTimeout,
    fetch:async(url,init)=>{
      called={url,init};
      return {ok:true,json:async()=>({reply_pt:'Olá!',reply_en:'Hello!',verdict:'conversation',provider:'GroqCloud'})};
    }
  };
  vm.runInNewContext(bridge,sandbox);
  const reply=await sandbox.window.meuInglesGptAsk({mode:'conversation',message:'Hi',level:'A1'});
  assert.strictEqual(called.url,'https://meu-ingles-claudio.netlify.app/api/groq-chat');
  assert.strictEqual(reply.reply_pt,'Olá!');
  assert.strictEqual(reply.reply_en,'Hello!');
  // Ao vivo antigo falha rápido, sem tela de login.
  await assert.rejects(()=>sandbox.window.meuInglesTurboAuth());

  // 2) Voz: timeout remoto curto (<=6s) + reserva do aparelho presente.
  const tts=read('tts-v22.js');
  const timeout=Number(/REQUEST_TIMEOUT=(\d+)/.exec(tts)[1]);
  assert(timeout<=6000,'timeout da voz remota longo demais: '+timeout);
  assert(tts.includes('playDeviceFallback'),'voz de reserva do aparelho sumiu');
  assert(tts.includes('ctrl.abort()'),'requisição de voz tardia precisa ser abortada (sem fala duplicada)');

  // 3) Conversa da tela inicial tem reserva por turnos se o ao vivo cair.
  const home=read('home-v26.js');
  assert(home.includes('O professor está de volta'),'falta a reserva da conversa por microfone/texto');

  console.log('professor-regressao: OK');
})().catch(e=>{console.error(e);process.exit(1)});
