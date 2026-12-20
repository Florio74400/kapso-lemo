// Onglets de pilotage ajoutés à l'admin : Wording pull and push (vide pour l'instant), Deal en cours, Vidéo.
// Même habillage que le reste de l'admin (barre latérale, charte LEMO).
import { shell } from './crm-view.js';
import { DEAL_STAGES } from './deals.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// JSON glissé dans la page : on neutralise « < » pour qu'aucun texte ne puisse fermer la balise script.
const safeJson = (v) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, '');

export function wordingView({ company, todo }) {
  const body = `<div class="head"><div><h1>Wording pull and push</h1></div></div>
  <section class="card empty" style="margin-top:24px">Cet onglet est prêt. On le construit à la prochaine étape.</section>`;
  return shell({ company, active: 'wording', todo, title: 'Wording pull and push', body });
}

export function videoView({ company, todo }) {
  const body = `<div class="head"><div><h1>Vidéo</h1></div></div>
  <section class="card" style="margin-top:24px;max-width:640px">
    <div style="font-size:12px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--mute)">À créer</div>
    <p style="margin-top:8px;font-size:16px;line-height:1.55">Un générateur de vidéos : on donne une ou deux variables, il génère la vidéo directement, la dépose quelque part, et donne un lien pour pouvoir l'envoyer.</p>
  </section>`;
  return shell({ company, active: 'video', todo, title: 'Vidéo', body });
}

const DEALS_CSS = `<style>
.board{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;margin-top:24px;align-items:start}
.dcol{background:#F7F7F8;border:1px solid var(--line);border-radius:14px;padding:12px;min-height:200px;display:flex;flex-direction:column;gap:10px}
.dcol>header{display:flex;align-items:center;gap:8px;padding:2px 4px;font-weight:500;font-size:14px}
.dcol>header .n{margin-left:auto;color:var(--mute);font-size:13px;font-weight:400}
.st{width:9px;height:9px;border-radius:50%;flex:none}.st.a_faire{background:var(--blue)}.st.en_cours{background:var(--amber)}.st.termine{background:var(--green-ink)}
.dlist{display:flex;flex-direction:column;gap:10px;min-height:24px}
.dcol.over{outline:2px dashed #C9C9CF;outline-offset:-4px}
.deal{background:#fff;border:1px solid var(--line);border-radius:12px;padding:12px 12px 10px;box-shadow:0 1px 2px rgba(0,0,0,.03)}
.deal.drag{opacity:.4}
.dtop{display:flex;align-items:center;gap:10px}
.dlogo{width:34px;height:34px;border-radius:9px;display:grid;place-items:center;font-size:13px;font-weight:600;color:#fff;flex:none;cursor:grab}
.dname{flex:1;min-width:0;border:0;background:none;font:inherit;font-weight:600;font-size:15px;padding:4px 6px;border-radius:6px}
.dname:hover{background:var(--hover)}.dname:focus{outline:2px solid rgba(46,107,255,.2);background:#fff}
.dbtn{border:0;background:none;width:30px;height:30px;border-radius:8px;display:grid;place-items:center;cursor:pointer;color:#666;flex:none}
.dbtn:hover{background:var(--hover)}
.prog{display:flex;align-items:center;gap:8px;margin:10px 2px 4px;font-size:12px;color:var(--mute)}
.prog .track{flex:1;height:5px;background:#EEEEF1;border-radius:9px;overflow:hidden}.prog .fill{height:100%;background:var(--green-ink);border-radius:9px}
.feats{list-style:none;display:flex;flex-direction:column}
.feats li{display:flex;align-items:flex-start;gap:8px;padding:5px 2px;border-radius:6px;font-size:14px}
.feats li:hover{background:#FAFAFB}
.feats input{width:16px;height:16px;margin-top:2px;accent-color:var(--green-ink);flex:none;cursor:pointer}
.feats label{flex:1;cursor:pointer;line-height:1.35}
.feats li.done label{color:var(--soft);text-decoration:line-through}
.feats .x{border:0;background:none;color:var(--soft);cursor:pointer;font-size:16px;line-height:1;padding:0 4px;visibility:hidden}
.feats li:hover .x{visibility:visible}
.fadd input,.dadd input{width:100%;border:1px dashed transparent;background:none;border-radius:8px;padding:7px 8px;font:inherit;font-size:14px;color:var(--ink)}
.fadd input::placeholder,.dadd input::placeholder{color:var(--soft)}
.fadd input:hover,.dadd input:hover{border-color:#DCDCE0}
.fadd input:focus,.dadd input:focus{outline:0;border:1px solid #BDBDC4;background:#fff}
.dmore{display:none;border-top:1px solid var(--line);margin-top:8px;padding-top:10px;gap:8px;flex-direction:column}
.deal.open .dmore{display:flex}
.dmore textarea{width:100%;min-height:70px;border:1px solid var(--line);border-radius:8px;padding:8px 10px;font:inherit;font-size:14px;resize:vertical}
.dmore .row2{display:flex;gap:8px;align-items:center}
.dmore select{flex:1;border:1px solid var(--line);border-radius:8px;padding:7px 8px;font:inherit;font-size:14px;background:#fff}
.dmore .del{border:1px solid var(--line);background:#fff;border-radius:8px;padding:7px 12px;font-size:14px;color:var(--red-ink);cursor:pointer}
.dsaving{position:fixed;bottom:16px;left:50%;transform:translateX(-50%);background:var(--ink);color:#fff;font-size:13px;padding:8px 14px;border-radius:99px;opacity:0;transition:opacity .2s;pointer-events:none}
.dsaving.show{opacity:1}
@media (max-width:820px){
  .board{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;gap:12px;margin:18px -16px 0;padding:0 16px 8px}
  .dcol{flex:0 0 86%;scroll-snap-align:center}
  .feats .x{visibility:visible}
}
</style>`;

// Tout le tableau est dessiné côté navigateur à partir des données, puis chaque geste est enregistré tout de suite.
const DEALS_SCRIPT = `(function(){
  var data=JSON.parse(document.getElementById('deals-data').textContent);
  var deals=data.deals,stages=data.stages,board=document.getElementById('board'),toast=document.getElementById('dsaving');
  var COLORS=['#2E6BFF','#1E8A63','#C2412F','#7A5AF8','#D9822B','#0F8FA8','#B83280','#4B5563'];
  function e(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function initials(n){var w=String(n).trim().split(/\\s+/);return((w[0]||'')[0]||'').toUpperCase()+((w[1]||'')[0]||'').toUpperCase()}
  function color(n){var h=0;for(var i=0;i<n.length;i++)h=(h*31+n.charCodeAt(i))|0;return COLORS[Math.abs(h)%COLORS.length]}
  function find(id){for(var i=0;i<deals.length;i++)if(deals[i].id===id)return deals[i]}
  function inStage(s){return deals.filter(function(d){return d.stage===s}).sort(function(a,b){return a.position-b.position})}
  var pending=0;
  function save(path,body){
    pending++;toast.textContent='Enregistrement…';toast.classList.add('show');
    return fetch(path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body||{})})
      .then(function(r){if(!r.ok)throw new Error(r.status);return r.json()})
      .then(function(x){if(--pending===0)toast.classList.remove('show');return x})
      .catch(function(){pending=0;toast.textContent='Pas enregistré : recharge la page';toast.classList.add('show');throw new Error('save')});
  }
  function patch(d,body){return save('/deals/api/'+d.id,body).catch(function(){})}
  function card(d){
    var done=d.features.filter(function(f){return f.done}).length,total=d.features.length;
    return '<article class="deal" draggable="true" data-id="'+d.id+'">'
      +'<div class="dtop"><div class="dlogo" style="background:'+color(d.name)+'">'+e(initials(d.name))+'</div>'
      +'<input class="dname" value="'+e(d.name)+'" aria-label="Nom de l\\'entreprise">'
      +'<button type="button" class="dbtn" data-more aria-label="Plus d\\'options"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg></button></div>'
      +(total?'<div class="prog"><div class="track"><div class="fill" style="width:'+Math.round(done/total*100)+'%"></div></div><span>'+done+'/'+total+'</span></div>':'')
      +'<ul class="feats">'+d.features.map(function(f){
        return '<li class="'+(f.done?'done':'')+'"><input type="checkbox" id="f-'+d.id+'-'+e(f.id)+'" data-f="'+e(f.id)+'"'+(f.done?' checked':'')+'><label for="f-'+d.id+'-'+e(f.id)+'">'+e(f.label)+'</label><button type="button" class="x" data-x="'+e(f.id)+'" aria-label="Retirer">×</button></li>'}).join('')+'</ul>'
      +'<form class="fadd"><input placeholder="+ Fonctionnalité" maxlength="200"></form>'
      +'<div class="dmore"><textarea class="dnote" placeholder="Note (contact, contexte, prochaine étape…)">'+e(d.note)+'</textarea>'
      +'<div class="row2"><select class="dstage" aria-label="Colonne">'+stages.map(function(s){return '<option value="'+s.id+'"'+(s.id===d.stage?' selected':'')+'>'+e(s.label)+'</option>'}).join('')+'</select>'
      +'<button type="button" class="del" data-del>Supprimer</button></div></div>'
      +'</article>';
  }
  var openIds={};
  function render(focus){
    board.innerHTML=stages.map(function(s){var list=inStage(s.id);
      return '<section class="dcol" data-stage="'+s.id+'"><header><span class="st '+s.id+'"></span>'+e(s.label)+'<span class="n">'+list.length+'</span></header>'
        +'<div class="dlist" data-stage="'+s.id+'">'+list.map(card).join('')+'</div>'
        +'<form class="dadd" data-stage="'+s.id+'"><input placeholder="+ Ajouter une entreprise" maxlength="120"></form></section>'}).join('');
    Object.keys(openIds).forEach(function(id){var c=board.querySelector('.deal[data-id="'+id+'"]');if(c)c.classList.add('open')});
    if(focus){var el=board.querySelector(focus);if(el)el.focus()}
  }
  function dealOf(el){var c=el.closest('.deal');return c&&find(c.getAttribute('data-id'))}
  function moveTo(d,stage,before){
    var list=inStage(stage).filter(function(x){return x.id!==d.id});
    var i=before?list.indexOf(before):list.length;
    var prev=list[i-1],next=list[i];
    d.position=prev&&next?(prev.position+next.position)/2:prev?prev.position+1:next?next.position-1:1;
    d.stage=stage;render();patch(d,{stage:stage,position:d.position});
  }
  board.addEventListener('submit',function(ev){
    ev.preventDefault();var f=ev.target,input=f.querySelector('input'),v=input.value.trim();if(!v)return;
    if(f.classList.contains('dadd')){
      var stage=f.getAttribute('data-stage');input.value='';
      save('/deals/api',{name:v,stage:stage}).then(function(d){deals.push(d);render('.dadd[data-stage="'+stage+'"] input')}).catch(function(){});
    }else{
      var d=dealOf(f);if(!d)return;
      d.features.push({id:Math.random().toString(36).slice(2,10),label:v.slice(0,200),done:false});
      render('.deal[data-id="'+d.id+'"] .fadd input');patch(d,{features:d.features});
    }
  });
  board.addEventListener('change',function(ev){
    var t=ev.target,d=dealOf(t);if(!d)return;
    if(t.matches('[data-f]')){var id=t.getAttribute('data-f');d.features.forEach(function(f){if(f.id===id)f.done=t.checked});render();patch(d,{features:d.features})}
    else if(t.matches('.dname')){var n=t.value.trim();if(!n){t.value=d.name;return}d.name=n;render();patch(d,{name:n})}
    else if(t.matches('.dnote')){d.note=t.value;patch(d,{note:t.value})}
    else if(t.matches('.dstage')){moveTo(d,t.value,null)}
  });
  board.addEventListener('keydown',function(ev){if(ev.key==='Enter'&&ev.target.matches('.dname'))ev.target.blur()});
  board.addEventListener('click',function(ev){
    var t=ev.target.closest('button');if(!t)return;var d=dealOf(t);if(!d)return;
    if(t.hasAttribute('data-more')){var c=t.closest('.deal');c.classList.toggle('open');if(c.classList.contains('open'))openIds[d.id]=1;else delete openIds[d.id]}
    else if(t.hasAttribute('data-x')){var id=t.getAttribute('data-x');d.features=d.features.filter(function(f){return f.id!==id});render();patch(d,{features:d.features})}
    else if(t.hasAttribute('data-del')){if(!confirm('Supprimer '+d.name+' ?'))return;deals=deals.filter(function(x){return x!==d});render();save('/deals/api/'+d.id+'/delete').catch(function(){})}
  });
  var dragging=null;
  board.addEventListener('dragstart',function(ev){
    var c=ev.target.closest&&ev.target.closest('.deal');if(!c||/INPUT|TEXTAREA|SELECT/.test(ev.target.tagName))return;
    dragging=find(c.getAttribute('data-id'));c.classList.add('drag');ev.dataTransfer.effectAllowed='move';ev.dataTransfer.setData('text/plain',dragging.id);
  });
  board.addEventListener('dragend',function(){dragging=null;board.querySelectorAll('.drag,.over').forEach(function(x){x.classList.remove('drag','over')})});
  board.addEventListener('dragover',function(ev){
    var col=ev.target.closest('.dcol');if(!dragging||!col)return;ev.preventDefault();
    board.querySelectorAll('.over').forEach(function(x){if(x!==col)x.classList.remove('over')});col.classList.add('over');
  });
  board.addEventListener('drop',function(ev){
    var col=ev.target.closest('.dcol');if(!dragging||!col)return;ev.preventDefault();
    var stage=col.getAttribute('data-stage'),before=null;
    var cards=[].slice.call(col.querySelectorAll('.deal')).filter(function(c){return c.getAttribute('data-id')!==dragging.id});
    for(var i=0;i<cards.length;i++){var r=cards[i].getBoundingClientRect();if(ev.clientY<r.top+r.height/2){before=find(cards[i].getAttribute('data-id'));break}}
    var d=dragging;dragging=null;moveTo(d,stage,before);
  });
  render();
})();`;

export function dealsView({ company, todo, deals }) {
  const body = `${DEALS_CSS}<div class="head"><div><h1>Deal en cours</h1>
    <p class="sub">Une vignette par entreprise. Coche chaque fonctionnalité quand elle est développée. Pour changer de colonne, glisse la vignette ou passe par « ⋯ ».</p></div></div>
  <div class="board" id="board"></div>
  <div class="dsaving" id="dsaving" role="status" aria-live="polite"></div>
  <script type="application/json" id="deals-data">${safeJson({ deals, stages: DEAL_STAGES })}</script>`;
  return shell({ company, active: 'deals', todo, title: 'Deal en cours', body, script: DEALS_SCRIPT });
}

