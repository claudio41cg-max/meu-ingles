(()=>{
'use strict';

/* Professor ao vivo religado em 2026-12-21: a esfera usa o servidor
   professor-meuingles.shardweb.app, com login do Turbo guardado só como
   token neste aparelho. A conversa por turnos continua no Netlify como reserva. */
const CHAT='https://meu-ingles-claudio.netlify.app/api/groq-chat';
const TIMEOUT_MS=30000;
const TURBO='https://professor-meuingles.shardweb.app';
const TOKEN_KEY='meuIngles.turboToken.v1';
let loginPromise=null;


function injectLogin(){
  if(document.getElementById('gptTurboLogin'))return;
  const style=document.createElement('style');
  style.textContent=`.gptTurboLogin{position:fixed;inset:0;z-index:99999;display:none;place-items:center;padding:18px;background:rgba(3,8,15,.78)}.gptTurboLogin.open{display:grid}.gptTurboCard{width:min(100%,390px);background:#0b1728;color:#eef6ff;border-radius:20px;padding:18px}.gptTurboCard input{width:100%;box-sizing:border-box;margin:0 0 9px;border:1px solid #29415f;background:#07111e;color:white;border-radius:12px;padding:12px}.gptTurboActions{display:flex;gap:8px;justify-content:flex-end}.gptTurboActions button{border:0;border-radius:11px;padding:10px 13px;font-weight:800}.gptTurboEnter{background:#2586d4;color:white}.gptTurboError{min-height:18px;color:#ff8698;font-size:12px}`;
  document.head.appendChild(style);
  const wrap=document.createElement('div');
  wrap.id='gptTurboLogin';wrap.className='gptTurboLogin';
  wrap.innerHTML=`<div class="gptTurboCard"><h3>Entrar no professor</h3><p>Usuário claudio e a senha que você criou para o professor.</p><input id="gptTurboUser" autocomplete="username" value="claudio"><input id="gptTurboPass" type="password" autocomplete="current-password" placeholder="Senha do professor"><div id="gptTurboError" class="gptTurboError"></div><div class="gptTurboActions"><button type="button" id="gptTurboCancel">Cancelar</button><button type="button" class="gptTurboEnter" id="gptTurboEnter">Entrar</button></div></div>`;
  document.body.appendChild(wrap);
}
function login(){
  if(loginPromise)return loginPromise;
  injectLogin();
  const wrap=document.getElementById('gptTurboLogin'),user=document.getElementById('gptTurboUser'),pass=document.getElementById('gptTurboPass'),error=document.getElementById('gptTurboError'),enter=document.getElementById('gptTurboEnter'),cancel=document.getElementById('gptTurboCancel');
  wrap.classList.add('open');error.textContent='';setTimeout(()=>pass.focus(),50);
  loginPromise=new Promise((resolve,reject)=>{
    const cleanup=()=>{enter.onclick=null;cancel.onclick=null;pass.onkeydown=null;wrap.classList.remove('open');loginPromise=null;};
    const submit=async()=>{enter.disabled=true;enter.textContent='Entrando...';try{const r=await fetch(TURBO+'/__turbo/panel-login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:user.value.trim(),password:pass.value})});const d=await r.json().catch(()=>({}));if(!r.ok||!d.ok||!d.token)throw new Error(d.error||'Não foi possível entrar.');localStorage.setItem(TOKEN_KEY,d.token);pass.value='';cleanup();resolve(d.token);}catch(e){error.textContent=e?.message||String(e);}finally{enter.disabled=false;enter.textContent='Entrar';}};
    enter.onclick=submit;cancel.onclick=()=>{cleanup();reject(new Error('Login cancelado.'));};pass.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();submit();}};
  });
  return loginPromise;
}
async function token(){return localStorage.getItem(TOKEN_KEY)||login();}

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
window.meuInglesTurboAuth=token;
window.meuInglesTurboBase=TURBO;
window.meuInglesGptReset=()=>{};
window.meuInglesGptLogout=()=>{localStorage.removeItem(TOKEN_KEY);};
})();
