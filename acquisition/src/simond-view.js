// Page de démo façon plateforme LEMO : campagne Simond, onglet « Participants » (T2, T3, T4).
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = (d) => (d ? new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'Europe/Paris' }) : '');
const daysSince = (d) => (d ? Math.floor((Date.now() - new Date(d)) / 86400000) : null);

export function simondView({ campaign, people, closed, link, inactiveDays }) {
  const accepted = people.filter((p) => p.accepted_at);
  const informed = people.filter((p) => p.informed_at).length;
  const sinceDays = daysSince(campaign.since);
  const row = (p) => {
    const idle = p.accepted_at ? daysSince(p.last_at || p.accepted_at) : null;
    const inactive = idle != null && idle >= inactiveDays;
    const accord = p.accepted_at ? `<span class="ok">● Accepté le ${fmt(p.accepted_at)}</span>` : p.invited_at ? `<span class="sent">○ Envoyé le ${fmt(p.invited_at)}</span>` : '<span class="mute">Non envoyé</span>';
    const data = esc(JSON.stringify({ id: p.id, first: p.first_name, name: `${p.first_name} ${p.last_name}`, phone: p.display_phone, target: p.target, idle }));
    return `<tr class="${inactive ? 'idle' : ''}">
      <td data-l="Participant"><strong>${esc(p.first_name)} ${esc(p.last_name)}</strong>${p.live ? ' <span class="live" title="Données réelles : cette personne a validé l’accord sur WhatsApp">en direct</span>' : ''}<div class="mute small">#S${p.sid} · ${esc(p.display_phone)}${p.grp ? ` · ${esc(p.grp)}` : ''}</div></td>
      <td data-l="Accord">${accord}</td>
      <td data-l="Dernier retour">${p.last_at ? `${fmt(p.last_at)}${inactive ? ` <span class="badge">Inactif ${idle} j</span>` : ''}${p.last_text ? `<div class="quote">« ${esc(p.last_text.length > 90 ? `${p.last_text.slice(0, 88)}…` : p.last_text)} »</div>` : ''}` : p.accepted_at ? `<span class="mute">Aucun retour</span>${inactive ? ` <span class="badge">Inactif ${idle} j</span>` : ''}` : '<span class="mute">—</span>'}</td>
      <td data-l="Retours" class="num">${p.accepted_at ? p.answers : ''}</td>
      <td data-l="Relance">${p.accepted_at ? `${p.relanced_at ? `<div class="mute small">Relancé le ${fmt(p.relanced_at)}</div>` : ''}<button class="btn ${inactive ? 'warn' : 'line'}" data-act="relance" data-p="${data}">Relancer</button>` : p.invited_at ? `<button class="btn line" data-act="invite" data-p="${data}">Renvoyer l’invitation</button>` : ''}</td>
      <td data-l="Fin du test">${p.informed_at ? `<span class="ok">✓ Informé le ${fmt(p.informed_at)}</span>` : p.accepted_at ? `<button class="btn line" data-act="inform" data-p="${data}">Informer</button>` : ''}</td>
    </tr>`;
  };
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Participants · ${esc(campaign.name)}</title>
<style>
:root{--ink:#16161D;--mute:#6B6B78;--line:#E6E6EC;--bg:#F7F7F9;--green:#0F8A5F;--wa:#1DA851;--red:#C62828;--violet:#5B5BD6}
*{box-sizing:border-box}body{margin:0;font:15px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Inter,Roboto,sans-serif;color:var(--ink);background:var(--bg)}
.app{display:flex;min-height:100vh}.side{width:210px;background:#fff;border-right:1px solid var(--line);padding:18px 12px;flex-shrink:0}
.side .org{font-weight:700;padding:0 8px 14px}.side a{display:block;padding:8px 10px;border-radius:8px;color:var(--ink);text-decoration:none;font-size:14px}.side a.on{background:#EFEFF4;font-weight:600}
main{flex:1;padding:22px 28px;min-width:0}.crumb{font-size:13px;color:var(--mute)}h1{font-size:22px;margin:4px 0 12px}
.top{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap}
.tabs{display:flex;gap:4px;border-bottom:1px solid var(--line);margin:8px 0 16px}.tabs span{padding:8px 12px;font-size:14px;color:var(--mute)}.tabs span.on{color:var(--ink);font-weight:600;border-bottom:2px solid var(--ink)}
.meta{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;background:#fff;border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin-bottom:16px;font-size:14px}.meta b{display:block;font-size:12px;color:var(--mute);font-weight:500}
.card{background:#fff;border:1px solid var(--line);border-radius:12px;overflow:hidden}
.cardhead{display:flex;justify-content:space-between;align-items:center;padding:12px 14px;border-bottom:1px solid var(--line);gap:10px;flex-wrap:wrap}
table{width:100%;border-collapse:collapse}th{text-align:left;font-size:12px;color:var(--mute);font-weight:600;padding:10px 14px;border-bottom:1px solid var(--line)}td{padding:12px 14px;border-bottom:1px solid var(--line);vertical-align:top;font-size:14px}tr:last-child td{border-bottom:0}tr.idle{background:#FFFBFA}
.num{font-weight:600}.mute{color:var(--mute)}.small{font-size:12.5px;margin-top:2px}.ok{color:var(--green);font-weight:500}.sent{color:var(--violet);font-weight:500}
.quote{font-size:12.5px;color:var(--mute);margin-top:4px;max-width:300px}.badge{display:inline-block;background:#FDECEC;color:var(--red);border-radius:999px;font-size:11.5px;font-weight:700;padding:1px 8px;margin-left:4px}
.live{display:inline-block;background:#E7F6EC;color:var(--green);border-radius:999px;font-size:11px;font-weight:700;padding:1px 7px}
.btn{border:1px solid var(--line);background:#fff;border-radius:8px;padding:7px 12px;font-size:13.5px;cursor:pointer;font-weight:500;color:var(--ink)}.btn.dark{background:var(--ink);color:#fff;border-color:var(--ink)}.btn.wa{background:var(--wa);color:#fff;border-color:var(--wa)}.btn.warn{border-color:#F2B8B5;color:var(--red)}.btn.line{}
.status{display:inline-block;border-radius:999px;padding:2px 10px;font-size:12.5px;font-weight:600}.status.open{background:#E7F6EC;color:var(--green)}.status.closed{background:#EFEFF4;color:var(--mute)}
.foot{padding:10px 14px;font-size:13px;color:var(--mute);border-top:1px solid var(--line)}
.note{margin-top:14px;font-size:12.5px;color:var(--mute)}
dialog{border:0;border-radius:14px;padding:0;width:min(520px,94vw);box-shadow:0 20px 60px rgba(0,0,0,.25)}dialog::backdrop{background:rgba(20,20,30,.45)}
.dlg{padding:18px 18px 16px}.dlg h2{font-size:17px;margin:0 0 2px}.dlg .sub{font-size:13px;color:var(--mute);margin-bottom:12px}
.dlg label{display:block;font-size:12.5px;font-weight:600;margin:10px 0 4px}.dlg input,.dlg textarea{width:100%;border:1px solid var(--line);border-radius:8px;padding:9px 10px;font:inherit;font-size:14px}.dlg textarea{min-height:150px;resize:vertical}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:0 10px}.actions{display:flex;justify-content:flex-end;gap:8px;margin-top:14px;flex-wrap:wrap}
.chips{display:flex;gap:6px;margin-bottom:8px}.chip{border:1px solid var(--line);background:#fff;border-radius:999px;padding:5px 11px;font-size:13px;cursor:pointer}.chip.on{background:var(--ink);color:#fff;border-color:var(--ink)}
.tag{display:inline-block;background:#EFEFF4;border-radius:6px;padding:3px 8px;font-size:13px}
@media (max-width:820px){.side{display:none}main{padding:16px}table,thead,tbody,tr,td{display:block}thead{display:none}tr{border-bottom:1px solid var(--line);padding:6px 0}td{border:0;padding:6px 14px}td::before{content:attr(data-l);display:block;font-size:11.5px;color:var(--mute);font-weight:600}td:first-child::before{display:none}.grid2{grid-template-columns:1fr}}
</style></head><body><div class="app">
<aside class="side"><div class="org">Simond Chamonix</div><a href="#">Accueil</a><a href="#">Verbatims</a><a class="on" href="#">Campagnes</a><a href="#">Modèles WhatsApp</a><a href="#">Rapports</a><a href="#">Reverse</a><a href="#">Participants</a></aside>
<main>
  <div class="crumb">Campagnes / ${esc(campaign.folder)}</div>
  <div class="top"><h1>${esc(campaign.name)}</h1>
    <div style="display:flex;gap:8px"><button class="btn" data-copy="${esc(link)}">Copier le lien</button>${closed ? '<button class="btn" data-reopen>Rouvrir</button>' : '<button class="btn" data-close>⋯ Clôturer</button>'}</div></div>
  <div class="tabs"><span>Vue d’ensemble</span><span class="on">Participants ${people.length}</span><span>Parcours</span></div>
  <div class="meta"><div><b>Statut</b><span class="status ${closed ? 'closed' : 'open'}">${closed ? `Clôturée le ${fmt(closed)}` : '● Ouverte'}</span></div><div><b>Dossier</b>${esc(campaign.folder)}</div><div><b>Période</b>Depuis le ${fmt(campaign.since)}, ${sinceDays} jours</div><div><b>Canal</b>${esc(campaign.channel)}</div></div>
  <div class="card">
    <div class="cardhead"><div><strong>Participants</strong> <span class="mute small">· ${accepted.length} accord${accepted.length > 1 ? 's' : ''} · inactif au-delà de ${inactiveDays} jours sans retour</span></div><button class="btn dark" data-add>+ Ajouter</button></div>
    <table><thead><tr><th>Participant</th><th>Accord</th><th>Dernier retour</th><th>Retours</th><th>Relance</th><th>Fin du test</th></tr></thead><tbody>${people.map(row).join('')}</tbody></table>
    <div class="foot">${informed} testeur${informed > 1 ? 's' : ''} sur ${accepted.length} informé${informed > 1 ? 's' : ''} de la fin du test</div>
  </div>
  <p class="note">Démo : aucun message n’est envoyé par LEMO. Chaque bouton ouvre WhatsApp avec le message prêt, il reste à appuyer sur Envoyer. Les testeurs fictifs envoient vers le numéro de Florio. <a href="#" data-reset style="color:inherit">Remettre la démo à zéro</a></p>
</main></div>

<dialog id="add"><form class="dlg" data-addform>
  <h2>Ajouter un participant</h2><div class="sub">Il reçoit le lien de la campagne depuis votre WhatsApp, puis valide l’accord d’un clic.</div>
  <div class="grid2"><div><label>Prénom *</label><input name="first_name" required></div><div><label>Nom *</label><input name="last_name" required></div>
  <div><label>Téléphone *</label><input name="phone" type="tel" required placeholder="06 12 34 56 78"></div><div><label>E-mail (facultatif)</label><input name="email" type="email"></div></div>
  <label>Groupe</label><input name="grp" placeholder="Moniteurs ESF">
  <label>Campagnes *</label><span class="tag">${esc(campaign.name)} ✕</span>
  <div class="actions"><button type="button" class="btn" data-cancel>Annuler</button><button class="btn wa" type="submit">Ajouter et envoyer sur WhatsApp</button></div>
</form></dialog>

<dialog id="msg"><div class="dlg">
  <h2 data-title></h2><div class="sub" data-sub></div>
  <div class="chips" data-chips></div>
  <textarea data-text></textarea>
  <div class="sub" style="margin:6px 0 0">Texte de départ modifiable. Le message part de votre WhatsApp perso.</div>
  <div class="actions"><button type="button" class="btn" data-cancel>Annuler</button><button type="button" class="btn wa" data-open>Ouvrir dans WhatsApp</button></div>
</div></dialog>

<dialog id="close"><div class="dlg">
  <h2>Clôturer la campagne ?</h2><div class="sub" data-closelist></div>
  <div class="actions"><button type="button" class="btn" data-cancel>Annuler</button><button type="button" class="btn" data-closeanyway>Clôturer quand même</button><button type="button" class="btn dark" data-informfirst>Les informer d’abord</button></div>
</div></dialog>

<script>
const C=${JSON.stringify({ name: campaign.name, product: campaign.product, link })};
const NOT_INFORMED=${JSON.stringify(accepted.filter((p) => !p.informed_at).map((p) => `${p.first_name} ${p.last_name}`))};
const SIGN='Margaux';
const T={
  invite:(p)=>[['', 'Salut '+p.first+', voici le lien pour partager tes retours sur '+C.name+' avec Simond : '+C.link+'\\nTu cliques, tu envoies le message, et c’est parti. Merci ! '+SIGN]],
  relance:(p)=>[['', 'Salut '+p.first+', pas de nouvelles de ton test '+C.product+' depuis '+(p.idle||0)+' jours. Comment ça se passe ? Un vocal ou une photo sur Simond Chamonix suffit.\\n'+SIGN]],
  inform:(p)=>[['Produit conservé','Salut '+p.first+', le test du '+C.product+' est terminé. Merci beaucoup pour tes retours, ils nous ont vraiment servi. Tu peux garder le produit. Si tu as une question, réponds-moi ici.\\nUn dernier retour sur le produit ? Envoie-le sur Simond Chamonix.\\n'+SIGN],['Produit à rapporter','Salut '+p.first+', le test du '+C.product+' est terminé. Merci beaucoup pour tes retours, ils nous ont vraiment servi. Peux-tu rapporter le produit au bureau Simond de Chamonix avant le 15 janvier ? Si tu as une question, réponds-moi ici.\\nUn dernier retour sur le produit ? Envoie-le sur Simond Chamonix.\\n'+SIGN]],
};
const TITLE={invite:'Inviter ',relance:'Relancer ',inform:'Informer '};
const $=(s,r=document)=>r.querySelector(s);
const post=(url,body)=>fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body||{}),keepalive:true});
const openWa=(phone,text)=>{location.href='https://wa.me/'+phone+'?text='+encodeURIComponent(text)};
let cur=null;
document.querySelectorAll('[data-act]').forEach(b=>b.onclick=()=>{
  const p=JSON.parse(b.dataset.p),act=b.dataset.act,variants=T[act](p);cur={p,act};
  $('[data-title]').textContent=TITLE[act]+p.name;$('[data-sub]').textContent=p.phone+' · '+C.name;
  const chips=$('[data-chips]');chips.innerHTML='';
  if(variants.length>1)variants.forEach(([l,t],i)=>{const c=document.createElement('button');c.type='button';c.className='chip'+(i?'':' on');c.textContent=l;c.onclick=()=>{chips.querySelectorAll('.chip').forEach(x=>x.classList.remove('on'));c.classList.add('on');$('[data-text]').value=t};chips.append(c)});
  $('[data-text]').value=variants[0][1];$('#msg').showModal();
});
$('[data-open]').onclick=()=>{post('/simond/participants/'+cur.p.id+'/'+cur.act);openWa(cur.p.target,$('[data-text]').value)};
$('[data-add]').onclick=()=>$('#add').showModal();
$('[data-addform]').onsubmit=async(e)=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target));const r=await post('/simond/participants',f);if(!r.ok){alert('Vérifiez le prénom, le nom et le numéro.');return}const p=await r.json();openWa(p.phone,T.invite({first:p.first_name})[0][1])};
document.querySelectorAll('[data-cancel]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
const cl=$('[data-close]');if(cl)cl.onclick=()=>{if(!NOT_INFORMED.length){post('/simond/close',{closed:true}).then(()=>location.reload());return}$('[data-closelist]').innerHTML='<b>'+NOT_INFORMED.length+' testeur'+(NOT_INFORMED.length>1?'s':'')+' pas encore informé'+(NOT_INFORMED.length>1?'s':'')+'</b> : '+NOT_INFORMED.join(', ')+'.';$('#close').showModal()};
$('[data-closeanyway]').onclick=()=>post('/simond/close',{closed:true}).then(()=>location.reload());
$('[data-informfirst]').onclick=()=>{$('#close').close();const b=document.querySelector('[data-act=inform]');if(b){b.scrollIntoView({block:'center'});b.click()}};
const ro=$('[data-reopen]');if(ro)ro.onclick=()=>post('/simond/close',{closed:false}).then(()=>location.reload());
$('[data-reset]').onclick=(e)=>{e.preventDefault();if(confirm('Remettre la démo à zéro ?'))post('/simond/reset').then(()=>location.reload())};
document.querySelectorAll('[data-copy]').forEach(b=>b.onclick=()=>{navigator.clipboard.writeText(b.dataset.copy);b.textContent='Lien copié';setTimeout(()=>b.textContent='Copier le lien',1500)});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&!document.querySelector('dialog[open]'))location.reload()});
</script></body></html>`;
}
