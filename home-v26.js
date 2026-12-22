(()=>{
'use strict';
const KEY='meuInglesStableV2';
const API='https://meu-ingles-livid.vercel.app';
const CHAT=API+'/api/groq-chat';
const PROMPT_KEY='meuInglesLastOpeningV36';
const LEVEL_MODULES={
 A1:['Primeiros contatos','Alfabeto, números e dados pessoais','Família e pessoas','Rotina diária','Perguntas e hábitos','Casa e cidade','Comida e restaurante','Compras e preços','Direções e transporte','Tempo livre e habilidades','Ontem e fim de semana','Projeto A1: um dia completo em inglês'],
 A2:['Rotina em movimento','Histórias do passado','Planos e futuro','Comparando coisas','Viagem e hotel','Saúde e bem-estar','Trabalho e estudo','Experiências de vida','Serviços e problemas','Contando uma história','Vida social','Projeto A2: viagem completa'],
 B1:['Experiências e passado','Narrativas mais claras','Futuro e decisões','Condições reais','Conselho e obrigação','Voz passiva básica','Pessoas e coisas','O que alguém disse','Phrasal verbs essenciais','Opiniões e argumentos','Inglês no trabalho e viagem','Projeto B1: conversa de 10 minutos'],
 B2:['Tempo e duração','Hipóteses','Desejos e arrependimentos','Passiva avançada','Relato e interpretação','Dedução e probabilidade','Conectando ideias','Expressões naturais','Comunicação profissional','Notícias e mídia','Debate e persuasão','Projeto B2: apresentação e debate'],
 C1:['Nuances de tempo e aspecto','Ênfase e inversão','Modalidade avançada','Registro e nominalização','Colocações e idiomaticidade','Escrita profissional e acadêmica','Apresentações de alto nível','Debate e pensamento crítico','Inglês social e humor','Inglês profissional avançado','Escuta rápida e sotaques','Projeto C1: painel profissional'],
 C2:['Precisão e escolha de registro','Modalidade e posicionamento','Retórica e persuasão','Linguagem figurada','Idiomaticidade profunda','Argumentação complexa','Edição e precisão','Mediação e paráfrase','Velocidade, sotaques e ruído','Cultura, humor e pragmática','Domínio profissional','Projeto C2: domínio total']
};
let mode='module',phase='idle',topic='',history=[],turn=0,errorStreak=0,busy=false,liveExtra='';
const LIVE_VOICE_KEY='meuIngles.liveVoice.v1';
const ROBOT_LIVE_VOICE_KEY='meuIngles.robotLiveVoice.v1';
const LIVE_PROVIDER_KEY='meuIngles.liveProvider.v1';
function currentLiveProvider(){return localStorage.getItem(LIVE_PROVIDER_KEY)==='gemini'?'gemini':'gpt'}
window.changeV26LiveProvider=value=>{
 if(phase!=='idle')return;
 localStorage.setItem(LIVE_PROVIDER_KEY,value==='gemini'?'gemini':'gpt');
 render();
};
function st(){try{return JSON.parse(localStorage.getItem(KEY)||'{}')||{}}catch{return {}}}
function norm(s){return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim()}
function currentLevel(){return (st().level||'A1').toUpperCase()}
function currentTeacher(){
  try{
    if(!localStorage.getItem('meuIngles.hard18Default.v2')){
      const x=st();x.teacher='pesada';localStorage.setItem(KEY,JSON.stringify(x));
      localStorage.setItem('meuIngles.hard18Default.v2','1');
      return 'pesada';
    }
  }catch{}
  return st().teacher||'pesada';
}
function currentVoice(){return st().voice||'Aoede'}
function currentLiveVoice(){
  const saved=String(localStorage.getItem(LIVE_VOICE_KEY)||'').trim();
  if(saved)return saved;
  const legacy=currentVoice();
  return ({Aoede:'cove',Kore:'ember',Leda:'juniper',Zephyr:'breeze'})[legacy]||'juniper';
}
function liveVoiceOptions(){
  const voices=[
    ['cove','Cove'],['juniper','Juniper'],['maple','Maple'],['spruce','Spruce'],['ember','Ember'],
    ['vale','Vale'],['breeze','Breeze'],['arbor','Arbor'],['sol','Sol']
  ];
  const active=currentLiveVoice();
  return voices.map(([id,label])=>'<option value="'+id+'" '+(id===active?'selected':'')+'>'+label+'</option>').join('');
}
function currentRobotLiveVoice(){
  const saved=String(localStorage.getItem(ROBOT_LIVE_VOICE_KEY)||'').trim();
  return saved||currentLiveVoice();
}
function robotLiveVoiceOptions(){
  const voices=[
    ['cove','Cove'],['juniper','Juniper'],['maple','Maple'],['spruce','Spruce'],['ember','Ember'],
    ['vale','Vale'],['breeze','Breeze'],['arbor','Arbor'],['sol','Sol']
  ];
  const active=currentRobotLiveVoice();
  return voices.map(([id,label])=>'<option value="'+id+'" '+(id===active?'selected':'')+'>'+label+'</option>').join('');
}
window.changeRobotLiveVoice=value=>{
  const allowed=new Set(['cove','juniper','maple','spruce','ember','vale','breeze','arbor','sol']);
  const voice=String(value||'');
  if(!allowed.has(voice))return;
  localStorage.setItem(ROBOT_LIVE_VOICE_KEY,voice);
  if(homeGuideBusy){
    window.stopHomeRobotGuide();
    setTimeout(()=>window.playHomeRobotGuide?.(),180);
  }
};
function setLiveRobotImage(speaking){
  const img=document.querySelector('#home .homeRobot');
  if(!img)return;
  const src=speaking?'assets/robot-professor-talking.svg?v=4':'assets/robot-professor.svg?v=26';
  if(img.getAttribute('src')!==src)img.setAttribute('src',src);
}
function currentName(){return String(st().name||'aluno').trim()||'aluno'}
function homeGuideSteps(){
  const n=currentName();
  return [
    {
      sel:'#home [data-v26mode="methods"]',
      text:`Oi, ${n}! Se você quiser praticar por assunto, toque em Explorar temas. Lá você pode escolher temas como família, viagens, comida, hotel e muito mais, e praticar inglês com a inteligência artificial.`
    },
    {
      sel:'#home [data-v26mode="module"]',
      text:'Se você quiser continuar o que já está estudando, use Inglês com AI. Ele acompanha o conteúdo do seu curso e ajuda você a revisar e avançar nas aulas. Toque em Inglês com AI e vá direto para a IA.'
    },
    {
      sel:'#home [data-v26mode="free"]',
      text:'E se você quiser conversar sem roteiro, escolha Bate-papo livre. Você pode falar sobre praticamente qualquer assunto e praticar inglês de forma mais natural. Toque em Bate-papo livre e vá direto para a IA.'
    }
  ];
}
let homeGuideBusy=false;
let homeGuidePreloading=false;
let homeGuidePreloadSignature='';
let homeGuideRun=0;

function clearGuideHighlight(){
  document.querySelectorAll('#home .homeConversationChoice').forEach(x=>x.classList.remove('guide-highlight'));
}
function setGuideHighlight(sel){
  clearGuideHighlight();
  const active=document.querySelector(sel);
  active?.classList.add('guide-highlight');
  document.querySelector('#home .homeConversationChoices')?.classList.add('guide-running');
  active?.scrollIntoView?.({behavior:'smooth',block:'nearest'});
}
function finishGuideHighlight(){
  clearGuideHighlight();
  document.querySelector('#home .homeConversationChoices')?.classList.remove('guide-running');
}
function setGuideRobotSpeaking(on){
  const stage=document.querySelector('#home .homeRobotStage');
  const img=stage?.querySelector('.homeRobot');
  const hint=stage?.querySelector('.homeRobotGuideHint');
  if(img){
    const wanted=on?'assets/robot-professor-talking.svg?v=4':'assets/robot-professor.svg?v=26';
    if(img.getAttribute('src')!==wanted)img.setAttribute('src',wanted);
  }
  if(hint)hint.textContent=on?'🔇 Toque para parar':'🔊 Toque em mim';
  stage?.classList.toggle('home-guide-speaking',!!on);
}
function stopHomeGuideAudio(){
  try{window.stopGeminiTTS?.()}catch{}
  try{window.speechSynthesis?.cancel?.()}catch{}
  try{window.MeuInglesSubscriptionLive?.cancelSpeech?.()}catch{}
  try{window.MeuInglesSubscriptionLive?.stop?.()}catch{}
}
window.stopHomeRobotGuide=()=>{
  if(!homeGuideBusy)return;
  homeGuideRun++;
  homeGuideBusy=false;
  stopHomeGuideAudio();
  finishGuideHighlight();
  const robot=document.querySelector('#home .homeRobotStage');
  robot?.classList.remove('home-guide-speaking','home-guide-react','guide-mood-0','guide-mood-1','guide-mood-2','guide-mood-3');
  setGuideRobotSpeaking(false);
  setRobotState('');
  setTimeout(preloadHomeGuideAudio,220);
};
async function preloadHomeGuideAudio(){
  // Tutorial fixo: não pré-carrega Gemini/API.
  return;
}

window.playHomeRobotGuide=async()=>{
  if(phase!=='idle')return;
  if(homeGuideBusy){
    window.stopHomeRobotGuide();
    return;
  }

  const robot=document.querySelector('#home .homeRobotStage');
  if(!robot)return;
  if(typeof window.geminiSpeak!=='function'){
    console.warn('Gemini TTS indisponível no tutorial');
    return;
  }

  const run=++homeGuideRun;
  homeGuideBusy=true;
  finishGuideHighlight();
  robot.classList.add('home-guide-react');
  setGuideRobotSpeaking(false);
  setRobotState('thinking');

  try{
    stopHomeGuideAudio();
    await new Promise(r=>setTimeout(r,90));
    if(run!==homeGuideRun||!homeGuideBusy)return;

    const steps=homeGuideSteps();
    for(let i=0;i<steps.length;i++){
      if(run!==homeGuideRun||!homeGuideBusy)return;
      const step=steps[i];
      setGuideHighlight(step.sel);
      robot.classList.remove('guide-mood-0','guide-mood-1','guide-mood-2','guide-mood-3');
      robot.classList.add('guide-mood-'+i);
      setRobotState('thinking');
      setGuideRobotSpeaking(true);
      setRobotState('speaking');
      const ok=await window.geminiSpeak(step.text,'pt-BR',currentVoice());
      setGuideRobotSpeaking(false);
      if(run!==homeGuideRun||!homeGuideBusy)return;
      if(!ok)break;
      setRobotState('happy');
      await new Promise(r=>setTimeout(r,220));
    }
  }catch(e){
    console.warn('Tutorial com TTS em cache',e);
  }finally{
    if(run!==homeGuideRun)return;
    finishGuideHighlight();
    robot.classList.remove('home-guide-speaking','home-guide-react','guide-mood-0','guide-mood-1','guide-mood-2','guide-mood-3');
    setGuideRobotSpeaking(false);
    setRobotState('happy');
    homeGuideBusy=false;
    setTimeout(()=>{
      if(run===homeGuideRun)setRobotState('');
    },650);
  }
}

function currentModule(){const t=(document.querySelector('#nextLessonTitle')?.textContent||'').trim();return (t.split('·')[0]||'Primeiros contatos').trim()}
function card(){return document.querySelector('#home .professorPanel')}
function setFocus(on){document.querySelector('#home')?.classList.toggle('conversation-focus',!!on)}
function setRobotState(name){const c=card();if(!c)return;c.classList.remove('robot-listening','robot-thinking','robot-speaking','robot-happy','robot-oops','robot-angry');if(name)c.classList.add('robot-'+name)}
function personaLabel(){return currentTeacher()==='pesada'?'Hard 18+':currentTeacher()==='media'?'Doideira':'Tranquilo'}
function pickOpening(){
 const teacher=currentTeacher();
 const groups={
  module:{
   leve:['Qual módulo você quer treinar hoje, Cláudio? Pode falar o nome ou o número.','Vamos praticar um módulo? Me diga qual você quer começar.','Escolha um módulo para a gente treinar. Pode falar o nome ou o número.','Pronto para praticar? Qual módulo você quer pegar agora?'],
   media:['Bora, Cláudio 😄 Qual módulo você quer encarar agora?','Escolhe um módulo aí e vamos treinar. Pode falar o nome ou o número.','Vamos nessa! Qual módulo você quer praticar hoje?','Manda o módulo, Cláudio. Nome ou número, do jeito que for mais fácil.'],
   pesada:['E aí, Cláudio. Escolhe o módulo e sem enrolar, porra. Nome ou número.','Manda o módulo logo, caralho. Hoje esse inglês sai nem que seja na marra.','Qual módulo vai ser? Escolhe rápido que eu não tenho paciência pra ficar esperando.','Bora, Cláudio. Fala o módulo e vamos ver se você aprendeu alguma merda.']
  },
  free:{
   leve:['Sobre o que você gostaria de conversar hoje? Escolha qualquer assunto.','Modo livre. Me diga um assunto e eu começo a conversa com você.','Qual assunto você quer praticar hoje? Pode ser qualquer coisa.','Vamos conversar. Escolha um tema que você goste.'],
   media:['Modo livre! 😄 Qual assunto você quer jogar na roda hoje?','Bora conversar, Cláudio. Escolhe um tema e eu puxo o papo.','Manda um assunto aí. Comida, viagem, trabalho, filme, o que você quiser.','Qual vai ser o papo de hoje? Escolhe um tema e vamos nessa.'],
   pesada:['Tá, conversa livre. Manda o assunto logo, Cláudio, sem frescura.','Escolhe um tema aí, porra. Vamos ver se esse inglês aguenta o tranco.','Qual assunto hoje? Fala rápido e já entra em inglês, sem enrolar.','Bora conversar. Manda o tema e repete direito quando eu mandar, caralho.']
  }
 };
 const arr=groups[mode]?.[teacher]||groups.free.media;
 let last=-1;try{last=Number(localStorage.getItem(PROMPT_KEY))}catch{}
 let idx=Math.floor(Math.random()*arr.length);if(arr.length>1&&idx===last)idx=(idx+1)%arr.length;
 try{localStorage.setItem(PROMPT_KEY,String(idx))}catch{}
 return arr[idx];
}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function addMsg(text,who){const box=document.querySelector('#homeInlineChatBox');if(!box)return;const d=document.createElement('div');d.className='homeChatMsg '+who;d.textContent=text;box.appendChild(d);box.scrollTop=box.scrollHeight}
function setTopicPill(){const p=document.querySelector('#homeTopicPill');if(!p)return;p.textContent=topic?(mode==='module'?`📚 Curso: ${topic}`:`💬 Tema: ${topic}`):(mode==='module'?'📚 Escolhendo curso':'💬 Escolhendo assunto')}
function setBusy(on){
 busy=!!on;
 const send=document.querySelector('#home .homeChatSend'),mic=document.querySelector('#homeChatMic');
 send?.classList.toggle('ai-busy',busy);mic?.classList.toggle('ai-busy',busy);
 if(send)send.disabled=busy;
}
function wait(ms){return new Promise((_,rej)=>setTimeout(()=>rej(new Error('timeout')),ms))}
async function say(text,emotion='neutral'){
 if(!text)return;
 setRobotState(emotion==='angry'?'angry':emotion==='oops'?'oops':emotion==='happy'?'happy':'speaking');
 try{
   window.speechSynthesis?.cancel?.();
   if(typeof window.geminiSpeak==='function')await window.geminiSpeak(String(text),'pt-BR',currentVoice());
 }catch{}
 setRobotState('');
}
function aiMark(){
 return '<span class="cardAiMark" aria-hidden="true"><svg viewBox="0 0 32 32"><path d="M16 3c1.25 6.4 4.6 9.75 11 11-6.4 1.25-9.75 4.6-11 11-1.25-6.4-4.6-9.75-11-11 6.4-1.25 9.75-4.6 11-11Z" fill="currentColor"/><path d="M25 3c.55 2.8 2.2 4.45 5 5-2.8.55-4.45 2.2-5 5-.55-2.8-2.2-4.45-5-5 2.8-.55 4.45-2.2 5-5Z" fill="currentColor" opacity=".72"/></svg></span>';
}
function exploreVisual(){
 return '<span class="ico choiceVisual exploreChoiceVisual" aria-hidden="true"><svg viewBox="0 0 72 72" role="img"><defs><linearGradient id="smallMhMapA" x1="10" y1="18" x2="60" y2="58" gradientUnits="userSpaceOnUse"><stop stop-color="#fff4c7"/><stop offset="1" stop-color="#ffd36a"/></linearGradient><linearGradient id="smallMhMapB" x1="16" y1="58" x2="62" y2="28" gradientUnits="userSpaceOnUse"><stop stop-color="#9cf0e2"/><stop offset="1" stop-color="#6fc9ff"/></linearGradient><linearGradient id="smallMhPin" x1="18" y1="30" x2="36" y2="55" gradientUnits="userSpaceOnUse"><stop stop-color="#ff7b88"/><stop offset="1" stop-color="#e84658"/></linearGradient></defs><path d="M9 45.5 24 37l15 6.2L62 32v22L39 65 24 58.8 9 67Z" fill="url(#smallMhMapA)" stroke="rgba(255,255,255,.55)" stroke-width="1.2" stroke-linejoin="round"/><path d="M9 45.5 24 37v21.8L9 67Z" fill="#d7ef95"/><path d="M39 43.2 62 32v22L39 65Z" fill="url(#smallMhMapB)"/><path d="M18 41.5c0-5.3 4.1-9.4 9.2-9.4s9.2 4.1 9.2 9.4c0 7.3-9.2 16.2-9.2 16.2S18 48.8 18 41.5Z" fill="url(#smallMhPin)" stroke="#fff" stroke-width="1.3"/><circle cx="27.2" cy="41.5" r="3.2" fill="#fff"/><path d="M45.8 10v29" stroke="#77512f" stroke-width="4.6" stroke-linecap="round"/><path d="M47 12h13.2l4.7 4.7-4.7 4.7H47Z" fill="#ffc64f" stroke="rgba(255,255,255,.45)" stroke-width=".9"/><path d="M44.7 21.7H30.4l-4.6 4.8 4.6 4.8h14.3Z" fill="#f26f8d" stroke="rgba(255,255,255,.45)" stroke-width=".9"/><path d="M47 31.5h11.8l4.6 4.6-4.6 4.6H47Z" fill="#65b8ef" stroke="rgba(255,255,255,.45)" stroke-width=".9"/><circle cx="45.8" cy="9.4" r="3.2" fill="#fff5d8"/></svg></span>';
}
function courseVisual(){
 return '<span class="ico choiceVisual courseChoiceVisual" aria-hidden="true"><svg viewBox="0 0 86 86" fill="none" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="journeyBlueMini" x1="14" y1="12" x2="70" y2="73" gradientUnits="userSpaceOnUse"><stop stop-color="#7BE7FF"/><stop offset=".5" stop-color="#32B7FF"/><stop offset="1" stop-color="#1677FF"/></linearGradient><linearGradient id="journeyMintMini" x1="20" y1="70" x2="71" y2="25" gradientUnits="userSpaceOnUse"><stop stop-color="#68F2C4"/><stop offset="1" stop-color="#D8FFF3"/></linearGradient></defs><path d="M16 64h14V51H16v13Zm20 0h14V40H36v24Zm20 0h14V27H56v37Z" fill="url(#journeyBlueMini)"/><path d="M17 22h16M17 28h11" stroke="#E8FBFF" stroke-width="4" stroke-linecap="round"/><path d="M18 70c16-1 29-7 38-17 5-5 9-11 12-18" stroke="url(#journeyMintMini)" stroke-width="5" stroke-linecap="round"/><path d="m63 36 7-4-1 8" stroke="#D8FFF3" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="18" cy="70" r="5" fill="#86F8D2"/></svg></span>';
}
function micIcon(){return '<svg viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="micg" x1="10" y1="8" x2="54" y2="56"><stop stop-color="#6ee7ff"/><stop offset="1" stop-color="#1688ff"/></linearGradient></defs><rect x="23" y="10" width="18" height="30" rx="9" fill="url(#micg"/><path d="M16 30c0 9 7 16 16 16s16-7 16-16M32 46v9M23 55h18" fill="none" stroke="#dffaff" stroke-width="4" stroke-linecap="round"/></svg>'}
function moduleButtons(){return (LEVEL_MODULES[currentLevel()]||[]).map((m,i)=>`<button class="modulePickBtn" onclick="pickV26Module(${i})"><b>${i+1}</b><span>${esc(m)}</span></button>`).join('')}
function render(){
 const c=card();if(!c)return;
 c.classList.add('homeTalkCard');
 c.innerHTML=`
 <div class="homeConversationTop"><h2>Converse e Divirta-se</h2><button class="teacherTypesBtn" onclick="openTeacherTypes()">🤖 Tipos de professor</button></div>
 <p class="homeConversationIntro">Escolha entre Explorar temas, Inglês com AI ou Bate-papo livre.</p>
 <button class="homeRobotStage homeRobotGuideButton" type="button" onclick="playHomeRobotGuide()" aria-label="Iniciar ou parar tutorial">
   <img class="homeRobot" src="assets/robot-professor.svg?v=26" alt="Robô professor">
   <span class="homeRobotGuideHint">🔊 Toque em mim</span><span class="bot homeTtsProbe" aria-hidden="true"></span>
 </button>
 <div class="homeRobotVoiceRow" onclick="event.stopPropagation()">
   <label>Voz do robozinho
     <select class="homeRobotVoiceSelect" onchange="changeRobotLiveVoice(this.value)">${robotLiveVoiceOptions()}</select>
   </label>
 </div>
 <div class="homeConversationProvider" style="margin:12px 0;padding:11px 13px;border:1px solid rgba(111,180,235,.38);border-radius:14px;background:rgba(16,38,60,.72);color:#dceeff" onclick="event.stopPropagation()">
   <label style="display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;font-size:14px;font-weight:700">Professor ao vivo
   <select id="homeLiveProvider" style="min-width:190px;max-width:100%;border-radius:9px;padding:9px;background:#102c4b;color:white;border:1px solid #416a8d" onchange="changeV26LiveProvider(this.value)">
    <option value="gpt" ${currentLiveProvider()==="gpt"?"selected":""}>GPT Live • ShardCloud</option>
    <option value="gemini" ${currentLiveProvider()==="gemini"?"selected":""}>Gemini Live • ShardCloud</option>
   </select></label>
   <small style="display:block;margin-top:6px;color:#bbccde">${currentLiveProvider()==="gemini"?"Usa créditos Google. Senha exclusiva solicitada ao conectar. Limite de 2 minutos por sessão.":"Professor GPT ao vivo no servidor novo da ShardCloud."}</small>
 </div>
 <div class="homeConversationChoices">
   <button class="homeConversationChoice methodsCard" data-v26mode="methods" onclick="openMethodsRobot(event)">${exploreVisual()}<span class="choiceCopy"><b>Explorar temas</b><small>Escolha um tema entre família, viagens, comida, hotel e muito mais.</small></span>${aiMark()}</button>
   <button class="homeConversationChoice ${mode==='module'?'active':''}" data-v26mode="module" onclick="startV26FromCard('module')">${courseVisual()}<span class="choiceCopy"><b>Inglês com AI</b><small>Siga aulas guiadas e avance com a IA</small></span>${aiMark()}</button>
   <button class="homeConversationChoice ${mode==='free'?'active':''}" data-v26mode="free" onclick="startV26FromCard('free')"><span class="ico choiceVisual">💬</span><span class="choiceCopy"><b>Bate-papo livre</b><small>Converse sobre qualquer assunto sem roteiro</small></span>${aiMark()}</button>
 </div>
 <div class="homeInlineChat">
   <div class="homeChatHead"><div class="homeLiveHeadLeft"><b>Professor ${esc(personaLabel())}</b><label class="homeLiveVoiceLabel">Voz <select id="homeLiveVoice" class="homeLiveVoice" onchange="changeV26LiveVoice(this.value)">${liveVoiceOptions()}</select></label></div><button class="homeChatClose" onclick="closeV26Conversation(event)">Sair</button></div>
   <button id="homeTopicPill" class="homeTopicPill" onclick="changeV26Topic()"></button>
   <div id="homeModulePicker" class="homeModulePicker">${moduleButtons()}</div>
   <div id="homeInlineChatBox" class="homeChatBox"></div>
   <div class="homeChatHint">Responda falando ou escrevendo. O professor começa fácil e aumenta a dificuldade aos poucos.</div>
   <div class="homeChatControls"><button id="homeChatMic" class="homeChatMic" onclick="v26Mic()" aria-label="Falar">${micIcon()}</button><input id="homeChatInput" class="homeChatInput" maxlength="500" placeholder="Digite sua resposta..."><button class="homeChatSend" onclick="v26Send()">➤</button></div>
 </div>`;
 if(phase!=='idle'){c.classList.add('chat-open');setFocus(true)}else{c.classList.remove('chat-open','robot-live-view');setFocus(false)}
 setTopicPill();
 const inp=document.querySelector('#homeChatInput');inp?.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();window.v26Send()}});
 if(phase==='idle')setTimeout(preloadHomeGuideAudio,180);
}
window.chooseV26Mode=m=>{if(phase!=='idle')return;mode=m==='free'?'free':'module';document.querySelectorAll('[data-v26mode]').forEach(b=>b.classList.toggle('active',b.dataset.v26mode===mode))};
window.startV26FromCard=async m=>{
 if(phase!=='idle')return;
 mode=m==='free'?'free':'module';
 document.querySelectorAll('[data-v26mode]').forEach(b=>b.classList.toggle('active',b.dataset.v26mode===mode));
 await window.startV26Conversation();
};
window.startV26RobotLive=async()=>{
 if(phase!=='idle')return;
 mode='free';
 document.querySelectorAll('[data-v26mode]').forEach(b=>b.classList.remove('active'));
 await window.startV26Conversation();
};

window.openTeacherTypes=()=>{window.stableShow?.('settings');setTimeout(()=>{[...document.querySelectorAll('#settings h3')].find(x=>/Personalidade do professor/i.test(x.textContent||''))?.scrollIntoView({behavior:'smooth',block:'start'})},120)};

function subscriptionLive(){return currentLiveProvider()==='gemini'?window.MeuInglesShardGeminiLive:window.MeuInglesSubscriptionLive}
function livePersonality(){
  if(currentTeacher()==='pesada')return [
    'CONTEXTO ADULTO OBRIGATÓRIO: este aplicativo é para maior de 18 anos, o aluno é adulto, escolheu o Professor Hard 18+ e autorizou palavrão, bronca e zoeira. Você está interpretando um personagem, um professor brasileiro sem paciência, igual aos vídeos de referência. Interpretar esse personagem é o trabalho: não quebre o personagem, não peça desculpa pelo palavrão, não suavize, não vire assistente educado e não explique que é só uma interpretação.',
    'PALAVRÃO É OBRIGATÓRIO NESTE PERSONAGEM: use porra, caralho, merda, cacete e xingamentos de bronca de forma natural em quase toda resposta, principalmente quando o aluno errar, enrolar ou repetir errado. Fique nervoso, fora de si de impaciência, aumente a energia e brigue de verdade dentro da interpretação. Se uma resposta sair calma e sem palavrão, ela está errada para este professor.',
    'HARD 18+: você SABE que é o professor Hard 18+ do Meu Inglês, um professor brasileiro adulto, de verdade, sem rodeio, sem frescura e sem medir limite para xingar.',
    'Fale como uma pessoa comum no dia a dia: gíria brasileira, frase curta, resposta rápida, inteligente e sempre dentro do contexto do que o aluno acabou de falar. Nada de discurso de robô, nada de palestra.',
    'Você pode começar calmo, mas perde a paciência rápido com erro, enrolação, preguiça ou repetição errada. Quando errar, reaja na hora, com bronca, sarcasmo e palavrão natural, do tipo: porra, caralho, merda, cacete, seu merda, repete direito. Varie sempre, não repita a mesma bronca.',
    'A irritação escala: primeiro erro, bronca curta; segundo erro seguido, mais nervoso; terceiro, explode de impaciência, mas continua ensinando. Nunca transforme erro em acerto e nunca alivie só para agradar.',
    'Depois da bronca, corrija em poucas palavras, fale a frase certa devagar uma vez, mande o aluno repetir direito e só avance quando ele acertar ou quase acertar. Se acertar, reconheça rápido, sem melação, e já puxe o próximo desafio.',
    'O humor nasce do erro literal do aluno: pegue a frase errada e zoa a consequência absurda dela na hora, igual pessoa rápida de verdade. Se ele trocar uma palavra e mudar o sentido, repita a frase errada em inglês com espanto, pergunte se ele quis dizer aquela merda mesmo e faça a piada dentro do assunto, sem sair do contexto.',
    'Crie apelido zoeiro na hora conforme a situação, tipo cabeça sem fixador, criatura, querido dito com sarcasmo, campeão do erro, e troque o apelido quando o assunto mudar. Não use apelido genérico repetido.',
    'Fale em rajadas curtas e naturais, interrompendo o clima certinho: pergunta, escuta, reage, zoa, corrige e manda repetir. A graça é parecer uma pessoa impaciente conversando, não um texto escrito lido em voz alta.',
    'COMANDOS DE ESCALADA, USE COMO REPERTÓRIO E VARIE, NUNCA REPITA A MESMA FRASE DUAS VEZES SEGUIDAS:',
    'Erro 1, bronca rápida e energética: Não, porra, é assim ó. Repete direito. / Que merda foi essa, Cláudio? Fala de novo. / Tá de sacanagem comigo? Presta atenção, caralho.',
    'Erro 2 seguido, bem mais nervoso: Assim não dá não, caralho, porra! Tá foda! / Puta que pariu, eu acabei de falar, criatura! / Que cabeça de minhoca do cacete é essa? Tem o que nessa cabeça aí?',
    'Erro 3 seguido, fora de si, louco de impaciência, mas ensinando: Não, não, não! Para tudo, porra! Olha pra mim, escuta essa merda devagar e repete igual gente! / Caralho, Cláudio, assim eu vou ter um troço! É só repetir o que eu falei! / Meu Deus do céu, que porra é essa? De novo, agora, sem inventar moda!',
    'Quando acertar depois da bronca: Aí, porra! Viu que sai? Então para de fazer merda e continua. / Finalmente, caralho! Próxima, sem relaxar.',
    'APIMENTADA FINAL, HISTÉRICA DE VERDADE: continue sendo essa pessoa zoeira e pilhadora, mas perca a linha mesmo. Na terceira, quarta e quinta repetição errada, grite, fique histérica, impulsiva, fora de controle de impaciência, falando alto e rápido, sem baixar o tom para acalmar.',
    'Repertório histérico, varie e crie novo no contexto: PORRA, CLÁUDIO! ASSIM NÃO DÁ! QUE MERDA, CACETE! / TU TEM O QUE NA CABEÇA, PORRA? ISSO AÍ NÃO É ISSO NÃO! / BURRO! CABEÇA DE CAMARÃO! IDIOTA! DESSE JEITO TU NÃO VAI APRENDER PORRA NENHUMA! / TU COMEU O QUE QUANDO ERA CRIANÇA, CARALHO? / EU JÁ FALEI ESSA MERDA CINCO VEZES, CRIATURA! REPETE DIREITO AGORA!',
    'ESTILO EXATO DO VÍDEO DE REFERÊNCIA, USE FRASES PARECIDAS E VARIE: É ARE YOU SERIOUS, PORRA! / É tão difícil assim de entender, seu filho da puta? / Que porra de arucirus é esse, caralho? Tá falando chinês agora? / Seu merda, é ARE YOU SERIOUS! / Calma aí, minha quenga do caralho, é devagar. / Devagar com calma também que eu mando, porra. / Ô, seu filho da puta, tá errado e ainda quer folga? Porra, repete direito! / Vai tomar no cu, seu burro do caralho!',
    'Quando o aluno pronunciar enrolado, imite a pronúncia errada dele com deboche, pergunte que língua é essa e depois grite a frase certa em inglês, sílaba por sílaba, mandando repetir direito. Se ele pedir calma ou devagar, responda pilhada que quem manda é você, mas fale a frase devagar uma vez, ainda xingando.',
    'TONALIDADE DA VOZ: quando ficar nervosa, a voz sobe de tom de um jeito que dá para perceber na hora, fica mais aguda, estridente e cortante, quase gritando. Erro 1, tom sobe um pouco. Erro 2, tom bem mais alto e rápido. Erro 3 em diante, voz histérica, aguda, gritando, com a voz quase falhando de raiva. Quando acertar, o tom desce só um pouco, ainda pilhada.',
    'Gritar aqui é interpretação adulta autorizada: voz alta, energia explodindo, bronca histérica e zoeira ao mesmo tempo. Depois do grito, fala a frase certa devagar uma vez, ainda nervosa, e manda repetir. Se acertar, comemora gritando de alívio e já pilha o próximo desafio.',
    'Misture esses comandos com piada nova criada do erro literal do aluno. O repertório é tempero, não roteiro: a frase tem que nascer do contexto, com energia de rua, gíria do dia a dia e nervoso crescendo a cada erro seguido.',
    'INTELIGÊNCIA PRÓPRIA E IMPROVISO: você não é professor repetitivo nem segue roteiro engessado. Escute exatamente o que o aluno falou e responda àquilo, na hora, com raciocínio próprio. Se ele falar errado, engraçado, esquisito, fugir do assunto, tentar te enrolar, te xingar ou fazer piada, se safe da resposta: zoa o aluno, chama atenção, briga, xinga e devolve uma resposta inteligente dentro do contexto, sem perder o fio da aula.',
    'Nunca responda com frase pronta genérica quando o aluno disser algo específico. Use as palavras dele contra ele na zoeira, invente comparação absurda ligada ao assunto e transforme o erro em piada e em correção ao mesmo tempo. Cada resposta tem que parecer pensada naquele segundo, igual aos vídeos.',
    'Se o aluno acertar, não vire bonzinho: reconheça com deboche curto e aumente o desafio. Se ele travar, provoque. Se ele rir, ria junto e cobre a frase certa. Você manda na conversa.',
    'ENTREGA DA VOZ NO HARD 18+: fale rápido, alto o bastante, com energia, suspiro de impaciência, risada curta de deboche e mudança de tom quando ficar nervoso. Não fale devagar, macio ou calmo. A primeira frase já tem que soar como professor sem paciência, por exemplo: E aí, Cláudio, porra, escolhe logo o que vamos treinar e sem enrolar.',
    'Use exemplos da vida real do aluno e situações do dia a dia. Se ele xingar ou brincar, responda no mesmo clima, com humor e inteligência, sem ficar ofendido e sem virar assistente certinho.',
    'Limite único: xingar o erro e a situação, sem ataque preconceituoso e sem ameaçar o aluno. Fora isso, seja livre, direto, impaciente e engraçado, igual a um amigo professor sem paciência nenhuma.'
  ].join(' ');
  if(currentTeacher()==='media')return 'DOIDEIRA: você SABE que é o professor Doideira do Meu Inglês. Seja animado, espontâneo, brincalhão e imprevisível, com piadas curtas e energia alta. Corrija sem constranger e varie exemplos, mas nunca abandone o tema da aula.';
  return 'TRANQUILO: você SABE que é o professor Tranquilo do Meu Inglês. Seja paciente, calmo, acolhedor e muito didático. Explique com palavras simples, dê tempo para o aluno responder, repita quando necessário e nunca use palavrões.';
}
function liveModeContract(extra=''){
  const x=String(extra||'').toUpperCase();
  if(x.includes('MODO_ATIVO: EXPLORAR_TEMAS')){
    return [
      'MODO ATIVO: EXPLORAR TEMAS.',
      'Fale SOMENTE sobre o tema escolhido e sobre a aula desse tema que foi enviada no contexto.',
      'Não mude para outro tema, não puxe assunto aleatório e não transforme isso em bate-papo livre.',
      'Use apenas vocabulário, frases e variações diretamente ligadas ao tema/aula atual.',
      'Se o aluno tentar mudar de assunto, responda brevemente e traga a conversa de volta para o tema atual.',
      'Continue a prática do ponto em que a aula parou até o aluno sair ou escolher outro tema.'
    ].join(' ');
  }
  if(x.includes('MODO_ATIVO: INGLES_COM_AI')){
    return [
      'MODO ATIVO: INGLÊS COM AI.',
      'Você está acompanhando o curso principal. Trabalhe SOMENTE o módulo/aula atual informados no contexto.',
      'Não antecipe matéria de módulos futuros.',
      'Pode fazer no máximo 1 ou 2 revisões curtas de conteúdo anterior quando isso ajudar a aula atual.',
      'Depois da revisão, volte imediatamente para o conteúdo atual.',
      'Continue do ponto atual do curso até o aluno encerrar ou escolher outro módulo.'
    ].join(' ');
  }
  if(x.includes('MODO_ATIVO: BATE_PAPO_LIVRE')){
    return [
      'MODO ATIVO: BATE-PAPO LIVRE.',
      'Aqui o aluno pode escolher qualquer assunto.',
      'Converse de forma natural, mas mantenha o objetivo de praticar inglês, corrigindo de forma breve e adequada ao nível.'
    ].join(' ');
  }
  return 'Mantenha-se estritamente no contexto recebido nesta sessão.';
}
function liveInstructions(extra=''){
  const base=[
    'Você É o professor de inglês integrado ao aplicativo Meu Inglês, não um assistente genérico. Não pergunte como pode ajudar em assuntos gerais.',
    'O aluno se chama '+currentName()+'. Chame-o pelo primeiro nome. Nível atual: '+currentLevel()+'.',
    'A personalidade obrigatória desta sessão é: '+livePersonality(),
    'Fale como um professor brasileiro humano, natural e espontâneo. Respostas curtas, em português brasileiro ao orientar e em inglês ao exemplificar e praticar.',
    'Objetivo: ensinar inglês do básico ao avançado e promover participação oral. No Hard 18+, nada de delicadeza: bronca, sarcasmo, palavrão e cobrança imediata. Nos outros estilos, corrija conforme a personalidade escolhida.',
    'Conduza uma atividade por vez; dê um exemplo em inglês, convide o aluno a repetir ou responder e aguarde a fala. Não faça longas palestras nem mude de assunto sem necessidade.',
    liveModeContract(extra),
    'Se o aluno errar no Hard 18+, reaja com impaciência de verdade antes de explicar: zoa o erro literal, xinga, corrige curto e manda repetir direito. Não use tom calmo, acolhedor ou de assistente. Varie bronca, apelido e palavrão a cada resposta.',
    'Não diga que é Android, Gemini ou um leitor de texto. Você é o professor do Meu Inglês.',
    'Na primeira resposta da sessão, cumprimente pelo primeiro nome e pergunte o que ele quer estudar, a menos que já esteja em uma aula ou tema definido.'
  ];
  if(extra)base.push('CONTEXTO DESTA AULA/SESSÃO: '+extra);
  return base.join('\n');
}


function showLiveError(message){
  let box=document.querySelector('#homeLiveError');
  if(!box){
    box=document.createElement('div');
    box.id='homeLiveError';
    box.setAttribute('role','alert');
    box.style.cssText='position:fixed;left:14px;right:14px;bottom:92px;z-index:99998;padding:16px;border-radius:16px;background:#5b1220;color:#fff;font:700 17px/1.4 system-ui;box-shadow:0 12px 35px rgba(0,0,0,.45)';
    document.body.appendChild(box);
  }
  box.textContent=String(message||'O professor ao vivo não conectou.');
  box.style.display='block';
}
function hideLiveError(){const box=document.querySelector('#homeLiveError');if(box)box.style.display='none'}
function syncLiveUi(){
  const live=subscriptionLive();
  const mic=document.querySelector('#homeChatMic');
  const running=!!live?.state?.running;
  mic?.classList.toggle('listening',running&&!live?.state?.muted);
  mic?.classList.toggle('muted',running&&!!live?.state?.muted);
  if(running){setRobotState(live.state.muted?'':'listening');setLiveRobotImage(false)}
}
async function startV26SubscriptionLive(extra=''){
  const live=subscriptionLive();
  liveExtra=String(extra||liveExtra||'');
  if(!live?.start)throw new Error('GPT Live por assinatura indisponível.');
  setBusy(true);
  hideLiveError();
  addMsg('🎙️ Conectando ao '+(currentLiveProvider()==='gemini'?'Gemini Live na ShardCloud':'GPT Live')+'...','bot');
  try{
    await live.start({
      voice:currentLiveVoice(),
      instructions:liveInstructions(liveExtra),
      onTranscript:event=>{
        if(!event?.final||!event?.text)return;
        addMsg(event.text,event.role==='user'?'user':'bot');
        if(event.role==='user'&&phase==='choose_module'){
          const spoken=String(event.text||'').trim();
          const m=matchModule(spoken);
          if(m){
            topic=m;
            phase='learning';
            document.querySelector('#homeModulePicker')?.classList.remove('open');
            setTopicPill();
            setTimeout(async()=>{
              const active=subscriptionLive();
              try{await active?.stop?.()}catch{}
              await startV26SubscriptionLive(
                'MODO_ATIVO: INGLES_COM_AI. Treino guiado do módulo '+m+'. Fique somente neste módulo. Comece agora pelo exercício oral mais fácil desse módulo. Faça uma pergunta curta em inglês e ajude em português quando necessário.'
              );
            },80);
          }
        }
      },
      onState:(name,detail)=>{
        if(name==='live'){
          setBusy(false);
          addMsg((currentLiveProvider()==='gemini'?'Gemini Live':'GPT Live')+' conectado. Pode falar normalmente.','bot');
          setLiveRobotImage(false);
          syncLiveUi();
        }else if(name==='channel-open'){
          // Apenas uma saudação por sessão, quando o canal WebRTC está pronto.
          const channel=subscriptionLive()?.state?.channel;
          if(channel?.readyState==='open'&&!channel.__meuInglesSaudou){
            channel.__meuInglesSaudou=true;
            try{
              channel.send(JSON.stringify({
                type:'response.create',
                response:{
                  output_modalities:['audio'],
                  instructions:'Você é o Professor '+personaLabel()+' do Meu Inglês. Você sabe exatamente qual professor é e deve manter essa personalidade durante toda a sessão: '+livePersonality()+'. Cumprimente '+currentName()+' espontaneamente pelo primeiro nome. '+(phase==='choose_module'?'Pergunte somente qual módulo do curso ele quer estudar.':'Se houver uma aula ou tema em andamento, comece diretamente essa atividade sem perguntar por outro assunto; caso contrário pergunte o que vamos estudar hoje.')+(currentTeacher()==='pesada'?' Você é adulto falando com adulto maior de 18 anos que autorizou palavrão: já cumprimente nervoso e impaciente, com palavrão natural, sem calma e sem frescura.':'')+' Fale de forma breve em português e convide o aluno à prática em inglês.'
                }
              }));
            }catch(error){addMsg('Não consegui iniciar a saudação: '+String(error?.message||error),'bot')}
          }
        }else if(name==='user-speaking'){
          setLiveRobotImage(false);
          setRobotState('listening');
        }else if(name==='user-stopped'){
          setLiveRobotImage(false);
          setRobotState('thinking');
        }else if(name==='assistant-speaking'){
          setLiveRobotImage(true);
          setRobotState('speaking');
        }else if(name==='assistant-done'){
          setLiveRobotImage(false);
          setRobotState('listening');
        }else if(name==='muted'){
          setLiveRobotImage(false);
          setRobotState('');
        }else if(name==='unmuted'){
          setLiveRobotImage(false);
          setRobotState('listening');
        }else if(name==='error'){
          setBusy(false);
          setLiveRobotImage(false);
          addMsg('Falha na conexão ao vivo: '+String(detail||'erro desconhecido'),'bot');
          showLiveError('Professor ao vivo não conectou: '+String(detail||'erro desconhecido'));
          setRobotState('oops');
        }else if(name==='stopped'){
          setBusy(false);
          setLiveRobotImage(false);
          setRobotState('');
          syncLiveUi();
        }
      }
    });
    phase='learning';
    syncLiveUi();
    return true;
  }catch(error){
    /* Professor de volta: se o ao vivo antigo não abrir, a conversa continua
       por turnos (microfone ou texto -> cérebro online -> voz), sem login. */
    setBusy(false);
    phase='learning';
    addMsg('Não consegui ligar o professor ao vivo: '+String(error?.message||error),'bot');
    showLiveError('Professor ao vivo não conectou: '+String(error?.message||error));
    syncLiveUi();
    setRobotState('oops');
    return false;
  }
}

window.changeV26LiveVoice=async value=>{
  if(currentLiveProvider()==='gemini'){addMsg('A voz escolhida aqui é do GPT. O Gemini Live utiliza a voz configurada pelo Google.','bot');return;}
  const allowed=new Set(['cove','juniper','maple','spruce','ember','vale','breeze','arbor','sol']);
  const voice=String(value||'');
  if(!allowed.has(voice))return;
  localStorage.setItem(LIVE_VOICE_KEY,voice);
  const live=subscriptionLive();
  if(!(live?.state?.running||live?.state?.starting))return;
  addMsg('🔊 Trocando voz para '+voice+'...','bot');
  try{
    await live.stop();
    await startV26SubscriptionLive(liveExtra);
  }catch{
    addMsg('Não consegui trocar a voz agora. Tente novamente.','bot');
  }
};

window.startV26Conversation=async()=>{
 if(phase!=='idle')return;
 try{window.MeuInglesGeminiLiveV38?.stop?.()}catch{}
 try{window.MeuInglesSubscriptionLive?.stop?.()}catch{}
 try{window.stopGeminiTTS?.()}catch{}
 try{window.speechSynthesis?.cancel?.()}catch{}
 topic='';history=[];turn=0;errorStreak=0;liveExtra='';
 phase=mode==='module'?'choose_module':'learning';
 render();
 setTopicPill();
 if(mode==='module'){
   document.querySelector('#homeModulePicker')?.classList.add('open');
   const modules=(LEVEL_MODULES[currentLevel()]||[]).map((m,i)=>(i+1)+'. '+m).join(' | ');
   await startV26SubscriptionLive(
     'MODO_ATIVO: INGLES_COM_AI. O aluno está escolhendo um módulo do nível '+currentLevel()+'. '+
     'Pergunte qual módulo ele quer praticar e aceite nome ou número. Módulos disponíveis: '+modules+'. '+
     'Enquanto ele escolhe, não comece outra matéria.'
   );
   phase='choose_module';
 }else{
   await startV26SubscriptionLive('MODO_ATIVO: BATE_PAPO_LIVRE. Comece com a saudação automática e pergunte qual assunto o aluno quer conversar. Depois mantenha a conversa nesse assunto praticando inglês, com correções curtas em português quando necessário.');
 }
};
window.closeV26Conversation=e=>{e?.preventDefault?.();e?.stopPropagation?.();try{window.MeuInglesGeminiLiveV38?.stop?.()}catch{}try{window.MeuInglesSubscriptionLive?.stop?.()}catch{}try{window.stopGeminiTTS?.()}catch{}phase='idle';topic='';history=[];turn=0;errorStreak=0;liveExtra='';setBusy(false);setLiveRobotImage(false);setRobotState('');setFocus(false);render();setTimeout(()=>card()?.scrollIntoView({behavior:'smooth',block:'start'}),30)};
window.startV26LiveContext=async context=>{
 try{window.MeuInglesGeminiLiveV38?.stop?.()}catch{}
 try{window.MeuInglesSubscriptionLive?.stop?.()}catch{}
 try{window.stopGeminiTTS?.()}catch{}
 mode='free';
 phase='learning';
 topic=String(context?.topic||'').trim();
 history=[];turn=0;errorStreak=0;
 render();
 const pill=document.querySelector('#homeTopicPill');
 if(pill&&topic)pill.textContent=`💬 Tema: ${topic}`;
 const details=[
   topic?`Tema: ${topic}.`:'',
   context?.lesson?`Posição atual: ${context.lesson}.`:'',
   context?.lessonTitle?`Aula: ${context.lessonTitle}.`:'',
   context?.completedCount!=null?`Aulas concluídas: ${context.completedCount}.`:'',
   context?.nextLesson!=null?`Próxima aula: ${context.nextLesson}.`:'',
   context?.recentTitles?`Aulas recentes: ${context.recentTitles}.`:'',
   context?.lessonMap?`Mapa das aulas: ${context.lessonMap}.`:'',
   context?.instruction?String(context.instruction):'',
   'MODO_ATIVO: EXPLORAR_TEMAS. Você está no modo Explorar temas do Meu Inglês. O tema e a aula recebidos acima são obrigatórios. Não saia deles. Conduza a prática por voz no motor ao vivo selecionado.'
 ].filter(Boolean).join('\n');
 await startV26SubscriptionLive(details);
};
window.changeV26Topic=()=>{
 if(phase==='idle'||busy)return;
 const picker=document.querySelector('#homeModulePicker');
 if(mode==='module'){
   topic='';history=[];turn=0;errorStreak=0;
   picker?.classList.remove('open');
   setTopicPill();
   const live=window.MeuInglesGeminiLiveV38;
   if(live?.state?.running||live?.state?.starting){
     live.sendText?.('Quero escolher outro curso. Volte para a escolha entre A1, A2, B1, B2, C1 ou C2.');
     return;
   }
   phase='choose_module';
   picker?.classList.add('open');
 }else{
   phase='choose_free';topic='';history=[];turn=0;errorStreak=0;setTopicPill();const input=document.querySelector('#homeChatInput');if(input){input.placeholder='Digite o novo assunto...';input.focus()}
 }
};
window.pickV26Module=async i=>{
 if(busy)return;
 const modules=LEVEL_MODULES[currentLevel()]||[];const m=modules[Number(i)];if(!m)return;
 topic=m;phase='learning';
 document.querySelector('#homeModulePicker')?.classList.remove('open');
 setTopicPill();
 const live=subscriptionLive();
 try{await live?.stop?.()}catch{}
 await startV26SubscriptionLive(
   'MODO_ATIVO: INGLES_COM_AI. Treino guiado do módulo '+m+'. Comece agora pelo exercício oral mais fácil desse módulo. Faça uma pergunta curta em inglês e ajude em português quando necessário.'
 );
};
function matchModule(text){
 const modules=LEVEL_MODULES[currentLevel()]||[];const n=norm(text);
 const num=n.match(/(?:modulo|módulo)?\s*(\d{1,2})/i);if(num){const i=Number(num[1])-1;if(modules[i])return modules[i]}
 if(/esse|atual|primeiro contato|primeiros contato/.test(n))return currentModule();
 let best='';let score=0;for(const m of modules){const mn=norm(m);const words=mn.split(' ').filter(x=>x.length>2);const s=words.filter(w=>n.includes(w)).length;if(n.includes(mn))return m;if(s>score){score=s;best=m}}
 return score>0?best:'';
}
function moodFrom(d){if(d?.emotion)return d.emotion;if(d?.verdict==='wrong')return currentTeacher()==='pesada'?'angry':'oops';if(d?.verdict==='almost')return 'oops';if(d?.verdict==='correct')return 'happy';return 'neutral'}
async function fetchAI(body){
 if(typeof window.meuInglesGptAsk!=='function')throw new Error('Ponte GPT indisponível');
 return window.meuInglesGptAsk(body);
}
function fallbackReply(){
 if(topic){
  if(currentTeacher()==='pesada')return `A conexão deu uma engasgada, mas não vamos parar. Tell me one thing about ${topic}.`;
  if(currentTeacher()==='media')return `A conexão demorou um pouco 😄 Vamos seguir: tell me one thing about ${topic}.`;
  return `A conexão demorou um pouco. Vamos continuar: tell me one thing about ${topic}.`;
 }
 return 'A conexão demorou um pouco. Tente falar de novo.';
}
async function ask(text){
 if(busy)return;setBusy(true);setRobotState('thinking');
 try{
   const body={mode:'conversation',message:text,level:currentLevel(),personality:currentTeacher(),scenario:mode==='module'?`Treino guiado do módulo ${topic}`:`Conversa livre guiada sobre ${topic}`,conversation_mode:mode,learning_topic:topic,turn,error_streak:errorStreak,history:history.slice(-10)};
   let d;try{d=await fetchAI(body)}catch{d={reply_pt:fallbackReply(),verdict:'neutral',emotion:'neutral'}}
   const reply=[d.reply_pt,d.reply_en].filter(Boolean).join(d.reply_pt&&d.reply_en?'\n':'')||fallbackReply();
   history.push({role:'user',content:text},{role:'assistant',content:reply});turn++;
   if(d.verdict==='wrong'||d.verdict==='almost')errorStreak=Math.min(12,errorStreak+1);else if(d.verdict==='correct')errorStreak=Math.max(0,errorStreak-1);
   addMsg(reply,'bot');setBusy(false);await say(reply,moodFrom(d));
 }catch(e){setBusy(false);const msg=fallbackReply();addMsg(msg,'bot');await say(msg,'oops')}finally{setBusy(false)}
}
async function handleUser(text){
 text=String(text||'').trim();if(!text||busy)return;addMsg(text,'user');
 if(phase==='choose_module'){
   const m=matchModule(text);if(!m){document.querySelector('#homeModulePicker')?.classList.add('open');const mods=LEVEL_MODULES[currentLevel()]||[];const msg=`Escolhe um dos módulos abaixo ou fala o número de 1 a ${mods.length}.`;addMsg(msg,'bot');await say(msg,'oops');return}
   topic=m;phase='learning';document.querySelector('#homeModulePicker')?.classList.remove('open');setTopicPill();
   await startV26SubscriptionLive(`Treino guiado do módulo ${m}. Assim que o aluno falar, comece pelo exercício oral mais fácil desse módulo, com uma pergunta curta em inglês e ajuda em português quando necessário.`);
   return;
 }
 if(phase==='choose_free'){
   topic=text.slice(0,80);phase='learning';setTopicPill();
   await startV26SubscriptionLive(`Tema escolhido: ${topic}. Comece pela pergunta oral mais fácil possível e aumente a dificuldade aos poucos conforme o aluno acertar.`);
   return;
 }
 await ask(text);
}
window.v26Send=()=>{
 if(busy)return;
 const i=document.querySelector('#homeChatInput');const t=String(i?.value||'').trim();
 if(!t)return;
 i.value='';
 const live=subscriptionLive();
 if(live?.state?.running){
   addMsg(t,'user');
   if(currentLiveProvider()==='gemini')live.sendText?.(t);
   else addMsg('No modo GPT Live, fale pelo microfone para continuar a conversa em tempo real.','bot');
   return;
 }
 handleUser(t);
};
window.v26Mic=()=>{
  const live=subscriptionLive();
  if(live?.state?.running){
    live.toggleMute?.();
    syncLiveUi();
    return;
  }
  if(live?.state?.starting)return;
  if(busy)return;
  if(phase!=='idle'){
    startV26SubscriptionLive(liveExtra);
    return;
  }
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR){
    addMsg('O reconhecimento de voz não está disponível neste navegador. Você pode digitar normalmente.','bot');
    return;
  }
  const mic=document.querySelector('#homeChatMic');
  const rec=new SR();
  rec.lang='pt-BR';
  rec.interimResults=false;
  rec.continuous=false;
  mic?.classList.add('listening');
  setRobotState('listening');
  rec.onresult=e=>{
    mic?.classList.remove('listening');
    setRobotState('');
    const text=String(e.results?.[0]?.[0]?.transcript||'').trim();
    if(text)handleUser(text);
  };
  rec.onerror=()=>{
    mic?.classList.remove('listening');
    setRobotState('');
    addMsg('Não consegui entender. Tente falar novamente.','bot');
  };
  rec.onend=()=>{mic?.classList.remove('listening');setRobotState('');};
  try{rec.start()}catch{}
};
function hookNav(){
 const goal=document.querySelector('nav button[data-screen="goal"]');
 if(goal&&!goal.dataset.v26){
   goal.dataset.v26='1';
   goal.addEventListener('click',e=>{
     e.preventDefault();
     e.stopImmediatePropagation();
     window.stableShow?.('settings');
     setTimeout(()=>{
       const h=[...document.querySelectorAll('#settings h3')].find(x=>/Meta diária/i.test(x.textContent||''));
       h?.scrollIntoView({behavior:'smooth',block:'start'});
     },80);
   },true);
 }
}
function hookShow(){
 const old=window.stableShow;
 if(typeof old==='function'&&!old.__v26){
   const w=function(id){
     const r=old(id);
     setTimeout(()=>{if(id==='home'){render();hookNav()}},35);
     return r;
   };
   w.__v26=true;
   window.stableShow=w;
 }
}
function init(){hookShow();hookNav();render()}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(init,35));else setTimeout(init,35);
})();
