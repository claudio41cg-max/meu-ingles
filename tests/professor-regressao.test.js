'use strict';
/* Regressão do professor: esfera ligada ao servidor novo na ShardCloud,
   conversa por turnos de reserva e voz remota com timeout curto. */
const assert=require('assert');
const fs=require('fs');
const path=require('path');
const vm=require('vm');
const root=path.join(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');

(async()=>{
  // 1) Esfera aponta para a ShardCloud; turnos continuam no Netlify.
  const bridge=read('gpt-bridge-s20-v2.js');
  assert(!/railway/i.test(bridge),'ponte ainda depende do Railway');
  assert(bridge.includes('https://professor-meuingles.shardweb.app'),'esfera não aponta para a ShardCloud');
  assert(bridge.includes('meu-ingles-claudio.netlify.app/api/groq-chat'),'reserva por turnos sumiu');

  let called=null;
  const sandbox={
    window:{},
    localStorage:{getItem:()=>'token-teste',setItem:()=>{},removeItem:()=>{}},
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
  assert.strictEqual(sandbox.window.meuInglesTurboBase,'https://professor-meuingles.shardweb.app');
  assert.strictEqual(await sandbox.window.meuInglesTurboAuth(),'token-teste');

  // 2) Voz: timeout remoto curto (<=6s), sem voz do Android.
  const tts=read('tts-v22.js');
  const timeout=Number(/REQUEST_TIMEOUT=(\d+)/.exec(tts)[1]);
  assert(timeout<=6000,'timeout da voz remota longo demais: '+timeout);
  assert(!tts.includes('SpeechSynthesisUtterance'),'voz do Android ainda pode falar nas aulas');
  assert(tts.includes('ctrl.abort()'),'requisição de voz tardia precisa ser abortada (sem fala duplicada)');

  // 3) Sem voz do Android e sem nome antigo S20 na tela inicial.
  const home=read('home-v26.js');
  assert(home.includes('GPT Live • ShardCloud'),'nome do professor não foi atualizado');
  assert(!home.includes('GPT Live • S20'),'nome antigo S20 ainda aparece');
  assert(!home.includes('SpeechSynthesisUtterance'),'voz do Android ainda pode falar pelo professor');
  assert(home.includes('Não consegui ligar o professor ao vivo'),'erro do ao vivo precisa aparecer');
  assert(home.includes('showLiveError'),'erro do ao vivo precisa aparecer grande na tela');
  assert(home.includes('startV26SubscriptionLive(liveExtra)'),'microfone precisa religar o professor');

  assert.ok(home.includes('sem rodeio, sem frescura e sem medir limite para xingar'), 'Professor Hard 18+ sem rodeios');
assert.ok(home.includes('A irritação escala'), 'Professor Hard 18+ escala a irritação');
assert.ok(home.includes('meuIngles.hard18Default.v2'), 'Professor Hard 18+ vira o padrão');
assert.ok(home.includes('humor nasce do erro literal'), 'Professor Hard zoa o erro no contexto');
assert.ok(home.includes('ENTREGA DA VOZ NO HARD'), 'Voz Hard rápida e impaciente');
assert.ok(home.includes('INTELIGÊNCIA PRÓPRIA E IMPROVISO'), 'Professor Hard improvisa e zoa no contexto');
assert.ok(home.includes('CONTEXTO ADULTO OBRIGATÓRIO'), 'Hard 18+ adulto autorizado a xingar');
assert.ok(home.includes('PALAVRÃO É OBRIGATÓRIO'), 'Hard 18+ xinga de verdade');
assert.ok(home.includes('COMANDOS DE ESCALADA'), 'Hard com repertório de bronca por erro seguido');
assert.ok(home.includes('HISTÉRICA DE VERDADE'), 'Hard histérica gritando na repetição');
assert.ok(home.includes('TONALIDADE DA VOZ'), 'Voz Hard sobe de tom quando nervosa');
assert.ok(home.includes('ESTILO EXATO DO VÍDEO'), 'Hard igual ao vídeo de referência');
console.log('professor-regressao: OK');
})().catch(e=>{console.error(e);process.exit(1)});
