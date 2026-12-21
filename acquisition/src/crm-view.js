// CRM Early adopters, dans l'esprit de la plateforme LEMO : barre latérale, cartes de chiffres, liste claire.
// Pensé d'abord pour le téléphone : sur mobile, la barre latérale devient un menu, chaque personne est une carte
// avec un gros bouton « Écrire sur WhatsApp » (message prêt, modifiable avant l'envoi).
// Les pages Collectes et Réglages gardent leur ancienne mise en page : on ne fait que les lier.

// Icône de l'écran d'accueil (iPhone, Android) et du navigateur : le logo LEMO.
const APP_ICONS = `<link rel="apple-touch-icon" sizes="180x180" href="/public/apple-touch-icon.png">
<link rel="icon" type="image/png" sizes="32x32" href="/public/favicon-32.png">
<link rel="manifest" href="/public/manifest.webmanifest">
<meta name="apple-mobile-web-app-title" content="Démo LEMO"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">`;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const ICON = {
  refresh: '<path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  menu: '<line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/>',
  chat: '<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>',
  chevron: '<polyline points="6 9 12 15 18 9"/>',
  map: '<polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/><line x1="8" y1="2" x2="8" y2="18"/><line x1="16" y1="6" x2="16" y2="22"/>',
  wallet: '<rect x="2" y="6" width="20" height="14" rx="2"/><path d="M16 13h2"/><path d="M2 10h20"/>',
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  columns: '<rect x="3" y="4" width="18" height="16" rx="2"/><line x1="9" y1="4" x2="9" y2="20"/><line x1="15" y1="4" x2="15" y2="20"/>',
  video: '<rect x="2" y="6" width="14" height="12" rx="2"/><path d="m22 8-6 4 6 4z"/>',
};
const icon = (name, size = 18) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[name]}</svg>`;

const CSS = `
:root{--ink:#1A1A1A;--mute:#6B6B70;--soft:#9A9AA0;--line:#E9E9EC;--bg:#FFFFFF;--side:#FAFAFA;--hover:#F1F1F3;
  --blue:#2E6BFF;--green:#9FD9C4;--green-ink:#1E8A63;--red:#F2B3B3;--red-ink:#C2412F;--amber:#F5C76B;--wa:#1FA855}
*{box-sizing:border-box;margin:0;padding:0}
html,body{background:var(--bg);color:var(--ink)}
body{font:15px/1.45 -apple-system,BlinkMacSystemFont,"Inter","Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased}
a{color:inherit;text-decoration:none}
button,textarea{font:inherit;color:inherit}
.shell{display:flex;min-height:100vh;min-height:100dvh}
.side{width:248px;flex:none;background:var(--side);border-right:1px solid var(--line);display:flex;flex-direction:column;padding:18px 12px;position:sticky;top:0;height:100vh;height:100dvh;overflow-y:auto}
.brand{display:flex;align-items:center;justify-content:space-between;padding:4px 12px 18px}
.reload{background:none;border:0;padding:6px;cursor:pointer;color:var(--ink);border-radius:8px;display:inline-flex}.reload:hover{background:#F2F2F4}.reload.spin svg{animation:spin .7s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}
.brand strong{font-size:13px;letter-spacing:.06em;text-transform:uppercase}
.nav a{display:flex;align-items:center;gap:12px;padding:9px 12px;border-radius:8px;color:#333;font-size:15px}
.nav a:hover{background:var(--hover)}
.nav a.on{background:#EDEDF0;font-weight:500}
.nav a svg{color:#555}
.nav .count{margin-left:auto;font-size:12px;color:var(--mute);background:#fff;border:1px solid var(--line);border-radius:99px;padding:0 8px}
.group{margin:22px 12px 6px;font-size:13px;color:var(--mute)}
.me{margin-top:auto;display:flex;align-items:center;gap:10px;padding:10px 12px;border-top:1px solid var(--line)}
.avatar{width:32px;height:32px;border-radius:50%;background:#ECECEF;display:grid;place-items:center;font-size:12px;font-weight:600;color:#444;flex:none}
.me .who{min-width:0;font-size:13px;line-height:1.3}.me .who span{display:block;color:var(--mute);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.me a{margin-left:auto;color:var(--mute);padding:6px;border-radius:6px}.me a:hover{background:var(--hover)}
.main{flex:1;min-width:0;padding:32px 40px 64px}
.top{display:none}
h1{font-size:24px;font-weight:600;letter-spacing:-.01em}
.sub{color:var(--mute);margin-top:4px}
.head{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;flex-wrap:wrap}
.ghost{display:inline-flex;align-items:center;gap:8px;border:1px solid var(--line);border-radius:10px;padding:9px 14px;background:#fff;font-size:14px;cursor:pointer}
.ghost:hover{background:var(--hover)}
.stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px;margin-top:24px}
.card{border:1px solid var(--line);border-radius:14px;background:#fff;padding:20px 22px}
.stat .label{color:#444;font-size:15px}
.stat .value{font-size:34px;font-weight:500;letter-spacing:-.02em;margin-top:8px;line-height:1}
.stat .hint{color:var(--mute);font-size:13px;margin-top:8px}
.funnel{margin-top:16px}
.funnel h2,.list-head h2{font-size:16px;font-weight:500}
.frow{display:grid;grid-template-columns:180px 1fr 44px;align-items:center;gap:14px;padding:9px 0;border-bottom:1px solid var(--line);font-size:14px}
.frow:last-child{border-bottom:0}
.bar{height:10px;border-radius:6px;background:var(--blue)}
.frow strong{text-align:right;font-weight:500}
.tabs{display:flex;gap:6px;margin:28px 0 12px;overflow-x:auto;scrollbar-width:none}
.tabs a{white-space:nowrap;padding:7px 14px;border-radius:99px;border:1px solid var(--line);font-size:14px;color:#444;background:#fff}
.tabs a.on{background:var(--ink);border-color:var(--ink);color:#fff}
.tabs a span{color:var(--soft);margin-left:6px}.tabs a.on span{color:#BBB}
.people{border:1px solid var(--line);border-radius:14px;overflow:hidden;background:#fff}
.person{border-bottom:1px solid var(--line)}.person:last-child{border-bottom:0}
.row{display:grid;grid-template-columns:minmax(180px,1.1fr) minmax(0,2fr) 150px auto;gap:18px;align-items:center;padding:16px 20px}
.id{display:flex;align-items:center;gap:12px;min-width:0}
.id .name{font-weight:500}.id .meta{color:var(--mute);font-size:13px}
.moment{font-size:14px;color:#333;min-width:0}
.moment .blind{color:var(--mute);margin-top:2px}
.moment .clip{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.pill{display:inline-flex;align-items:center;gap:7px;font-size:13px;color:#333;white-space:nowrap}
.dot{width:8px;height:8px;border-radius:50%;background:var(--soft)}
.dot.todo{background:var(--blue)}.dot.done{background:var(--green-ink)}.dot.stop{background:var(--red-ink)}.dot.wip{background:var(--amber)}
.actions{display:flex;align-items:center;gap:8px;justify-content:flex-end}
.wa{display:inline-flex;align-items:center;justify-content:center;gap:8px;background:var(--ink);color:#fff;border:0;border-radius:10px;padding:10px 16px;font-size:14px;font-weight:500;cursor:pointer;white-space:nowrap}
.wa:hover{background:#000}
.more{border:1px solid var(--line);background:#fff;border-radius:10px;width:40px;height:40px;display:grid;place-items:center;cursor:pointer;color:#555}
.more svg{transition:transform .2s}.person.open .more svg{transform:rotate(180deg)}
.detail{display:none;padding:4px 20px 22px;background:#FCFCFD;border-top:1px solid var(--line)}
.person.open .detail{display:grid;grid-template-columns:1fr 1fr;gap:20px}
.detail h3{font-size:12px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--mute);margin:18px 0 8px}
.detail p,.detail pre{font-size:14px;color:#333;white-space:pre-wrap;font-family:inherit}
.quote{border-left:3px solid var(--line);padding-left:12px}
.detail textarea{width:100%;min-height:120px;border:1px solid var(--line);border-radius:10px;padding:12px;font-size:14px;background:#fff;resize:vertical}
.detail .send{margin-top:10px;display:flex;gap:8px;flex-wrap:wrap}
.empty{padding:40px 20px;text-align:center;color:var(--mute)}
.note{color:var(--mute);font-size:13px;margin-top:10px}
.inv{margin-top:2px;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.inv form{display:inline}
.chip{border:1px solid var(--line);background:#fff;border-radius:99px;padding:5px 12px;font-size:13px;cursor:pointer}
.chip:hover{background:var(--hover)}
.invitees{color:var(--mute);font-size:13px;margin-top:6px}
.form{max-width:560px;display:grid;gap:18px}
.field label{display:block;font-size:14px;font-weight:500;margin-bottom:6px}
.field input{width:100%;border:1px solid var(--line);border-radius:10px;padding:11px 12px;font:inherit;font-size:15px;background:#fff}
.field input:focus{outline:3px solid rgba(46,107,255,.15);border-color:#999}
.field .help{color:var(--mute);font-size:13px;margin-top:6px}
.saved{color:var(--green-ink);font-size:14px}
.kv{display:grid;grid-template-columns:160px 1fr;gap:8px 16px;font-size:14px}.kv span{color:var(--mute)}
code{font:13px ui-monospace,SFMono-Regular,Menlo,monospace;background:#F4F4F6;border-radius:6px;padding:2px 6px;word-break:break-all}
@media (max-width:1100px){.row{grid-template-columns:minmax(160px,1fr) minmax(0,1.6fr) auto}.row .state{display:none}}
@media (max-width:820px){
  .stats[style*="repeat(2"]{grid-template-columns:1fr!important}
  .side{position:fixed;z-index:20;left:0;top:0;transform:translateX(-100%);transition:transform .25s;box-shadow:0 0 40px rgba(0,0,0,.12)}
  .side.show{transform:none}
  .scrim{display:none;position:fixed;inset:0;background:rgba(0,0,0,.25);z-index:10}.scrim.show{display:block}
  .top{display:flex;align-items:center;justify-content:space-between;position:sticky;top:0;z-index:5;background:rgba(255,255,255,.95);backdrop-filter:blur(8px);border-bottom:1px solid var(--line);padding:12px 16px}
  .top strong{font-size:13px;letter-spacing:.06em;text-transform:uppercase}
  .top button{background:none;border:0;padding:6px;cursor:pointer}
  .main{padding:20px 16px 48px}
  h1{font-size:22px}
  .stats{grid-template-columns:1fr 1fr;gap:10px;margin-top:18px}
  .card{padding:16px}
  .stat .value{font-size:28px}
  .frow{grid-template-columns:120px 1fr 36px;font-size:13px}
  .head .ghost{width:100%;justify-content:center}
  .people{border:0;border-radius:0;background:none;display:grid;gap:12px}
  .person{border:1px solid var(--line);border-radius:14px;background:#fff;overflow:hidden}
  .row{grid-template-columns:1fr;gap:12px;padding:16px}
  .row .state{display:flex}
  .actions{justify-content:stretch}.actions .wa{flex:1;padding:13px 16px;font-size:15px}
  .person.open .detail{grid-template-columns:1fr;gap:0}
  .detail{padding:0 16px 18px}
  .kv{grid-template-columns:1fr;gap:2px}.kv span{margin-top:10px}
}
`;

const STEP = {
  awaiting_experience: ['wip', 'Accueilli'],
  awaiting_blindspot: ['wip', 'En cours'],
  awaiting_projection: ['todo', 'À recontacter'],
  experienced: ['todo', 'À recontacter'],
};

function status(m) {
  if (m.opted_out_at) return ['stop', 'STOP, ne plus contacter'];
  if (m.contacted_at) return ['done', `Contacté ${ago(m.contacted_at)}`];
  return STEP[m.state] || ['wip', m.state];
}

export function ago(date, now = Date.now()) {
  const s = Math.max(0, (now - new Date(date).getTime()) / 1000);
  if (s < 60) return "à l'instant";
  if (s < 3600) return `il y a ${Math.floor(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`;
  const d = Math.floor(s / 86400);
  return d === 1 ? 'hier' : `il y a ${d} jours`;
}

const initials = (n) => String(n || '?').trim().replace(/^(l['’]\s?|les?\s+|la\s+)/i, '').slice(0, 2).toUpperCase();
const phoneFmt = (p) => (p ? `+${p}`.replace(/^\+33(\d)(\d{2})(\d{2})(\d{2})(\d{2})$/, '+33 $1 $2 $3 $4 $5') : '');

// Démo pas terminée : où la personne s'est arrêtée (pour la fiche et le message de relance).
const STOPPED = {
  awaiting_experience: 'S’est arrêté(e) après l’accueil, sans répondre à la première question',
  awaiting_blindspot: 'S’est arrêté(e) à la dernière question, juste avant l’analyse',
};
export const stoppedAt = (m) => (!m.report && !m.opted_out_at ? STOPPED[m.state] || null : null);

// Message de Florio : ouverture et demande de rendez-vous fixes, une phrase de remerciement propre à la personne.
const ASK_15 = 'Auriez-vous, vous ou vos équipes, une quinzaine de minutes pour que je vous montre comment vous pourriez utiliser LEMO dans votre activité ?\n\nMerci et bonne journée,\nFlorio 🙂';
// Phrase de remerciement : écrite par l'IA (founder_message), ou extraite d'un ancien message complet.
export function thanksLine(founderMessage) {
  let t = String(founderMessage || '').trim();
  t = t.replace(/^Bonjour[^.]*?fondateur de LEMO[^.]*\.\s*/i, '');
  t = t.replace(/\s*(?:Si cela éveille votre intérêt, s|S)eriez-vous disponible pour en discuter\s*\?\s*(?:🙂)?\s*$/i, '').trim();
  return t || 'Merci d’avoir pris le temps de tester la démo.';
}
export function defaultMessage(m) {
  const first = String(m.first_name || '').trim().split(/\s+/)[0];
  const name = first ? ` ${first.charAt(0).toUpperCase()}${first.slice(1).toLowerCase()}` : '';
  const hello = `Bonjour${name}, je suis Florio, fondateur de LEMO, l’outil d’analyse émotionnelle.`;
  if (stoppedAt(m)) return `${hello} J’ai vu que vous aviez commencé la démo sur WhatsApp.\n\n${ASK_15}`;
  return `${hello} ${thanksLine(m.report?.founder_message)}\n\n${ASK_15}`;
}

// Invitations d'une personne : combien d'invités sont arrivés, combien il en reste, et de quoi en ajouter.
function invitesHtml(m) {
  if (!m.invite_code) return '<p>Débloquées à la fin de son parcours.</p>';
  const left = Math.max(0, m.invites_total - m.invited_count);
  const add = (n) => `<form method="post" action="/early-adopters/${esc(m.id)}/invites"><input type="hidden" name="add" value="${n}"><button class="chip" type="submit">+ ${n}</button></form>`;
  return `<div class="inv"><span><strong>${m.invited_count}</strong> invité${m.invited_count > 1 ? 's' : ''} arrivé${m.invited_count > 1 ? 's' : ''} · <strong>${left}</strong> restante${left > 1 ? 's' : ''} sur ${m.invites_total}</span>${add(1)}${add(5)}</div>
    ${m.invitees ? `<div class="invitees">Invités : ${esc(m.invitees)}</div>` : ''}`;
}

// Campagne créée par la personne (variante B) : la question posée et les retours reçus.
function campaignHtml(c) {
  const done = c.responses.filter((r) => r.state === 'done');
  const live = c.responses.filter((r) => r.state !== 'done' && r.state !== 'stopped').length;
  return `<h3>Campagne · ${esc(c.title)}</h3>
    <p class="quote">${esc(c.question)}</p>
    <p class="invitees">${done.length} réponse${done.length > 1 ? 's' : ''} complète${done.length > 1 ? 's' : ''}${live ? ` · ${live} en cours` : ''} · ${esc(ago(c.created_at))}</p>
    ${done.map((r, i) => `<p style="margin-top:10px"><strong>Retour ${i + 1}</strong><br>${(r.analysis?.lemo_lines || []).filter((l) => !/^d[ée]tail/i.test(l.label)).slice(0, 3).map((l) => `<strong>${esc(l.label)} :</strong> ${esc(l.text)}`).join('<br>')}</p>`).join('')}`;
}

function personHtml(m) {
  const r = m.report || {};
  const [dot, label] = status(m);
  const canWrite = m.phone && !m.opted_out_at;
  const lines = (r.lemo_lines || []).filter((l) => !/^d[ée]tail/i.test(l.label)).slice(0, 3);
  const moment = m.opted_out_at ? '<span class="blind">Réponses supprimées à sa demande</span>'
    : `<div class="clip">${esc(r.key_moment || m.experience || 'Pas encore raconté')}</div>${r.blind_spot ? `<div class="blind clip">Angle mort : ${esc(r.blind_spot)}</div>` : ''}`;
  return `<article class="person" data-id="${esc(m.id)}">
  <div class="row">
    <div class="id"><div class="avatar">${esc(initials(m.first_name))}</div><div><div class="name">${esc(m.first_name || 'Sans prénom')}</div>
      <div class="meta">${esc(ago(m.updated_at))}${m.relance_org ? '' : ` · invité par ${esc(m.inviter || 'lien général')}`}${m.invite_code ? ` · ${m.invited_count}/${m.invites_total} invitations` : ''}${m.relance_org ? ` · relance ${esc(m.relance_org)}` : m.sector ? ` · ${esc(SECTOR_LABEL[m.sector] || '')}` : ''}</div></div></div>
    <div class="moment">${moment}</div>
    <div class="state"><span class="pill"><span class="dot ${dot}"></span>${esc(label)}</span></div>
    <div class="actions">
      ${canWrite ? `<button class="wa" type="button" data-send>${icon('chat', 16)} Écrire sur WhatsApp</button>` : ''}
      <button class="more" type="button" data-toggle aria-label="Voir le détail">${icon('chevron', 18)}</button>
    </div>
  </div>
  <div class="detail">
    <div>
      ${m.experience ? `<h3>Son moment</h3><p class="quote">${esc(m.experience)}</p>` : ''}
      ${m.blindspot ? `<h3>${esc(m.followup || 'Relance')}</h3><p class="quote">${esc(m.blindspot)}</p>` : ''}
      ${lines.length ? `<h3>Vu par LEMO${r.thin ? ' · sur un exemple' : ''}</h3><p>${lines.map((l) => `<strong>${esc(l.label)} :</strong> ${esc(l.text)}`).join('<br>')}</p>` : ''}
      ${m.phone ? `<h3>Téléphone</h3><p>${esc(phoneFmt(m.phone))}</p>` : ''}
      <h3>Invitations</h3>${invitesHtml(m)}
      ${(m.campaigns || []).map(campaignHtml).join('')}
    </div>
    <div>
      ${canWrite ? `<h3>Message prêt (modifiable)</h3>
      <textarea data-msg>${esc(defaultMessage(m))}</textarea>
      <div class="send"><button class="wa" type="button" data-send data-phone="${esc(m.phone)}">${icon('chat', 16)} Envoyer depuis mon WhatsApp</button></div>
      <p class="note">Ne citez pas ce que la personne a confié à LEMO : gardez-le pour la discussion de vive voix.</p>` : ''}
    </div>
  </div>
</article>`;
}

// Habillage commun : barre latérale (menu sur mobile), compte en bas, contenu à droite.
export function shell({ company, active, todo = 0, title, body, script = '' }) {
  const nav = `
  <div class="brand"><strong>Démo LEMO</strong><button type="button" class="reload" data-reload aria-label="Actualiser" title="Actualiser">${icon('refresh', 18)}</button></div>
  <nav class="nav">
    <a class="${active === 'wording' ? 'on' : ''}" href="/wording">${icon('pen')} Wording pull and push</a>
  </nav>
  <div class="group">DEMO LEMO WhatsApp</div>
  <nav class="nav">
    <a class="${active === 'prospection' ? 'on' : ''}" href="/prospection">${icon('users')} Prospection <span class="count">${todo}</span></a>
    <a class="${active === 'tests' ? 'on' : ''}" href="/tests-produits">${icon('inbox')} Tests personnalisés</a>
    <a class="${active === 'skitest' ? 'on' : ''}" href="/ski-test">${icon('target')} Ski test ZAG</a>
    <a href="/simond">${icon('users')} Démo plateforme Simond</a>
    <a class="${active === 'unlimited' ? 'on' : ''}" href="/illimites">${icon('plus')} Illimités</a>
    <a class="${active === 'relances' ? 'on' : ''}" href="/relances" style="opacity:.45" title="Ancienne version, gardée pour les anciens liens">${icon('target')} Relances (ancien)</a>
  </nav>
  <div class="group">Administration</div>
  <nav class="nav">
    <a class="${active === 'costs' ? 'on' : ''}" href="/costs">${icon('wallet')} Coûts</a>
    <a class="${active === 'settings' ? 'on' : ''}" href="/settings">${icon('settings')} Réglages</a>
    <a class="${active === 'architecture' ? 'on' : ''}" href="/architecture">${icon('map')} Architecture</a>
  </nav>
  <div class="group sep">Suivi</div>
  <nav class="nav">
    <a class="${active === 'deals' ? 'on' : ''}" href="/deals">${icon('columns')} Deal en cours</a>
    <a class="${active === 'video' ? 'on' : ''}" href="/video">${icon('video')} Vidéo</a>
  </nav>
  <div class="me"><div class="avatar">${esc(initials(company.name))}</div><div class="who">${esc(company.name)}<span>${esc(company.admin_email)}</span></div>
    <a href="/logout" title="Sortir" aria-label="Sortir">${icon('logout', 17)}</a></div>`;
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#FFFFFF">${APP_ICONS}<title>${esc(title)} · Démo LEMO</title><style>${CSS}</style></head><body>
<div class="shell">
  <aside class="side" id="side">${nav}</aside>
  <div class="scrim" id="scrim"></div>
  <div style="flex:1;min-width:0">
    <header class="top"><button type="button" id="open" aria-label="Menu">${icon('menu', 22)}</button><strong>Démo LEMO</strong><button type="button" class="reload" data-reload aria-label="Actualiser" title="Actualiser">${icon('refresh', 22)}</button></header>
    <main class="main">${body}</main>
  </div>
</div>
<script>
(function(){
  var side=document.getElementById('side'),scrim=document.getElementById('scrim');
  function menu(on){side.classList.toggle('show',on);scrim.classList.toggle('show',on)}
  document.getElementById('open').addEventListener('click',function(){menu(true)});
  document.querySelectorAll('[data-reload]').forEach(function(b){b.addEventListener('click',function(){b.classList.add('spin');location.reload()})});
  scrim.addEventListener('click',function(){menu(false)});
})();
${script}
</script>
</body></html>`;
}

// Fiches dépliables : ouvrir, écrire (message prêt), marquer comme contacté.
const PEOPLE_SCRIPT = `(function(){
  var copy=document.getElementById('copy');
  if(copy)copy.addEventListener('click',function(e){
    var b=e.currentTarget,u=b.getAttribute('data-url');
    (navigator.clipboard?navigator.clipboard.writeText(u):Promise.reject()).then(function(){b.lastChild.textContent=' Lien copié'},function(){prompt('Votre lien d’invitation',u)});
  });
  document.querySelectorAll('.person').forEach(function(p){
    var t=p.querySelector('[data-toggle]');
    if(t)t.addEventListener('click',function(){p.classList.toggle('open')});
    p.querySelectorAll('[data-send]').forEach(function(btn){
      btn.addEventListener('click',function(){
        var box=p.querySelector('[data-msg]');
        if(!p.classList.contains('open')&&!btn.hasAttribute('data-phone')){p.classList.add('open');box&&box.focus();return}
        var phone=(p.querySelector('[data-phone]')||btn).getAttribute('data-phone');
        fetch('/early-adopters/'+p.getAttribute('data-id')+'/contacted',{method:'POST',keepalive:true}).catch(function(){});
        location.href='https://wa.me/'+phone+'?text='+encodeURIComponent(box?box.value:'');
      });
    });
  });
})();`;

const funnelHtml = (title, steps) => {
  const top = Math.max(1, ...steps.map((x) => x[1]));
  return `<section class="card funnel"><h2>${title}</h2><div style="margin-top:8px">
    ${steps.map(([l, n]) => `<div class="frow"><span>${l}</span><div><div class="bar" style="width:${Math.max(1.5, (n / top) * 100)}%"></div></div><strong>${n}</strong></div>`).join('')}
  </div></section>`;
};

// Homepage : ce qui demande votre attention aujourd'hui, tous circuits confondus.

const SECTOR_LABEL = { client: 'Expérience client', collaborateurs: 'Collaborateurs', direction: 'Comité de direction', autre: 'Moment raconté directement', aucun: 'Pas encore choisi' };

// Prospection : du lien d'invitation aux retours de la campagne (option B).


// ---------- Tests produits : l'architecture du parcours « retours produits » (trace pour la version plateforme) et les retours reçus ----------
export function testsView({ company, todo, tests, base }) {
  const step = (who, title, text, note = '') => `<div style="border:1px solid var(--line);border-radius:12px;background:#fff;padding:12px 14px">
      <div style="font-size:11px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--mute)">${esc(who)}</div>
      <div style="font-weight:600;margin-top:2px">${esc(title)}</div>
      ${text ? `<div style="margin-top:8px;background:#F6F6F8;border-radius:10px;padding:10px 12px;font-size:14px;line-height:1.5;white-space:pre-wrap">${esc(text)}</div>` : ''}
      ${note ? `<div style="margin-top:6px;font-size:12.5px;color:var(--mute)">${esc(note)}</div>` : ''}</div>`;
  const arrow = '<div style="text-align:center;color:var(--mute);font-size:18px;line-height:1">↓</div>';
  const lbl = (t) => `<div style="font-size:11px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--mute);margin:18px 0 8px">${t}</div>`;
  const STOP = '_Vos réponses restent confidentielles. Écrivez STOP à tout moment pour tout arrêter._';
  const kind = (t) => (t.mode === 'scenario' ? 'Scénario à boutons' : t.feedback_mode ? 'Retours produits' : t.review_mode ? 'Avis Google' : 'Démo personnalisée');
  const parcours = (t) => {
    const products = Array.isArray(t.products) ? t.products : [];
    const arrival = t.wa_message || `Bonjour LEMO, c’est {prénom}. Je souhaite tester la démo LEMO pour ${t.org}.`;
    if (t.mode === 'scenario') {
      const label = { message: 'Message', note: 'Note (italique)', buttons: 'Message avec boutons', question: 'Question (réponse libre ou vocal)', followup: 'Relance écrite par l’IA', multi: 'Choix multiples' };
      const out = [step('Le participant', 'Ouvre le lien direct, puis envoie le message prêt', arrival, 'LEMO reconnaît ce texte mot pour mot et lance le scénario.')];
      for (const sc of Array.isArray(t.scenario) ? t.scenario : []) {
        out.push(step('LEMO envoie', `${label[sc.kind] || sc.kind}${sc.when ? ` · ${sc.when}` : ''}`, `${sc.text || ''}${sc.options?.length ? `\n${sc.options.map((o) => `[${o}]`).join(' ')}` : ''}${sc.cta?.text ? `\n[${sc.cta.text}]` : ''}`));
        if (['question', 'buttons', 'followup', 'multi'].includes(sc.kind)) out.push(step('Le participant', sc.kind === 'buttons' ? 'Touche un bouton' : 'Répond (texte ou vocal)', ''));
      }
      out.push(step('LEMO envoie', `Fin : « ce que ${t.org} a capté » puis le texte de fin`, t.outro || '', 'Ressenti et angle mort analysés par l’IA sur les réponses, le dernier choix, puis le bouton « On en parle ? ».'));
      return out;
    }
    const fams = [...new Set(products.map((p) => p.family).filter(Boolean))];
    if (t.feedback_mode && fams.length) return [
      step('Le participant', 'Ouvre le lien direct, puis envoie le message prêt', arrival, 'LEMO reconnaît ce texte mot pour mot et rattache la personne à ce test.'),
      step('LEMO envoie', 'Message de bienvenue', t.cta_text || ''),
      step('Le participant', 'Envoie son retour : texte, vocal ou photos', '', t.feedback_wait_s > 0 ? `LEMO attend ${t.feedback_wait_s} s sans nouveau message : tout ce qui arrive pendant l’attente forme un seul retour. Pas de « en train d’écrire » pendant ce temps.` : 'La liste part après chaque message.'),
      ...(t.flow_id ? [step('LEMO envoie', 'Formulaire WhatsApp : le produit, dans un menu déroulant', `${t.outro || 'Merci ! De quel produit parlez-vous ?'}\n[Choisir le produit]\n→ fenêtre « Votre retour » : menu déroulant des ${products.length} produits (famille sous chaque nom), bouton « Envoyer »`, `Flow Meta ${t.flow_id}, un seul écran, un seul choix. Les listes famille puis produit restent le plan B (vider ce champ).`)] : []),
      ...(t.flow_id ? [] : [step('LEMO envoie', 'Liste 1 : la famille', `${t.outro || 'Merci ! De quel produit parlez-vous ? Choisissez d’abord la famille.'}\n[Choisir la famille ▾]\n${fams.map((f) => `• ${f} (${products.filter((p) => p.family === f).length} produits)`).join('\n')}`),
      step('LEMO envoie', 'Liste 2 : les produits de la famille', `Quel produit, parmi les … ?\n[Choisir le produit ▾]`, 'Au-delà de 10 produits : les 9 premiers, puis une 10e ligne « Autres … » qui envoie une liste avec la suite.')]),
      step('LEMO envoie', 'Confirmation', 'Merci, votre retour est bien enregistré pour {produit}.', 'Sans choix sous 10 minutes : pas de relance, le retour est enregistré « À classer ».'),
    ];
    if (t.feedback_mode) return [
      step('Le participant', 'Scanne le QR code (ou ouvre le lien), puis envoie le message prêt', arrival, 'La page ne demande pas de prénom. LEMO reconnaît ce texte mot pour mot et rattache la personne à ce test.'),
      step('LEMO envoie', 'Message de bienvenue', t.cta_text || ''),
      step('Le participant', 'Écrit, envoie une photo ou un vocal', '', 'Chaque message est enregistré comme un retour (le vocal est transcrit).'),
      step('LEMO envoie', 'Accusé de réception + liste des produits', `${t.outro || ''}\n\n[${t.list_button || 'Choisir le produit'} ▾]\n${products.map((p) => `• ${p.title}${p.description ? ` (${p.description})` : ''}`).join('\n')}`, 'Envoyé après CHAQUE retour. Liste WhatsApp : 10 produits maximum, nom de 24 caractères maximum.'),
      step('Le participant', 'Choisit le produit', '', t.choice_ack ? 'Le choix range les retours encore sans produit sous ce produit (un produit = une campagne).' : 'Le choix range les retours encore sans produit sous ce produit (un produit = une campagne). LEMO ne répond rien : ni message, ni réaction, ni « en train d’écrire ».'),
      ...(t.choice_ack ? [step('LEMO envoie', 'Message après le choix', t.choice_ack)] : []),
    ];
    const hello = 'Bonjour {prénom}, je suis LEMO, le moteur d’analyse émotionnelle en temps réel : avant, pendant et après chaque expérience. Je vous ai préparé une démo.';
    const page = step('Le participant', 'Ouvre le lien, saisit son prénom, puis envoie le message prêt', arrival, `Page : « Florio vous a préparé une démo LEMO pour ${t.org}. »`);
    const end = [
      step('LEMO envoie', `Synthèse : « ce que pourrait recevoir ${t.org} »`, '', 'Vu par LEMO (ressenti, bascule, angle mort, citation), comparé à la réponse probable d’une enquête à J+4.'),
      step('LEMO envoie', 'Fin du test : « voilà aussi ce qu’on peut faire »', t.outro || ''),
    ];
    if (t.review_mode) return [
      page,
      step('LEMO envoie', 'Accueil et mise en situation', `${hello}\n\n${t.moment_question || ''}`),
      step('LEMO envoie', 'Porte 1 : noter en 1 clic', `${t.cta_text || ''}\n[${t.cta_label || 'Noter sur Google'}] ${t.cta_url || ''}`),
      step('LEMO envoie', 'Porte 2 : dicter son avis', `Envie d’en dire plus ? Dictez votre avis en vocal : je le mets au propre pour vous.\n\n${STOP}${t.quick_answer ? '\n[Réponse rapide]' : ''}`),
      step('Le participant', 'Dicte son avis (ou touche « Réponse rapide »)', t.quick_answer ? `Réponse rapide : ${t.quick_answer}` : ''),
      step('LEMO envoie', 'Avis prêt', 'Votre avis est prêt. Touchez le bouton : il est copié et la page Google du magasin s’ouvre. Choisissez vos étoiles, collez, publiez.\n[Publier mon avis]', 'Avis mis au propre par l’IA (forme seulement, mêmes mots), page « Copier mon avis et ouvrir Google ».'),
      ...end,
    ];
    return [
      page,
      step('LEMO envoie', 'Accueil', hello),
      step('LEMO envoie', 'Question d’ouverture', `${t.moment_question || ''}\n\n${STOP}${t.quick_answer ? '\n_Pressé ? Touchez « Réponse rapide » : LEMO répond pour vous._\n[Réponse rapide]' : ''}`),
      step('Le participant', 'Raconte (texte ou vocal), ou touche « Réponse rapide »', t.quick_answer ? `Réponse rapide : ${t.quick_answer}` : ''),
      step('LEMO envoie', 'Dernière question, seulement si le récit ne couvre pas l’objectif', `Merci ! Il me manque quelques détails pour que vous viviez pleinement la démo.\n\n[phrase de l’IA] Une dernière question : ${t.last_question || ''}`, `Objectif : ${t.objective || ''}`),
      ...(t.cta_url ? [step('LEMO envoie', 'Bouton côté client', `${t.cta_text || ''}\n[${t.cta_label || 'Donner mon avis'}] ${t.cta_url}`)] : []),
      ...end,
    ];
  };
  const results = (t) => {
    const ms = t.members || [];
    if (t.feedback_mode) {
      const fbs = ms.flatMap((m) => (Array.isArray(m.scenario_answers) ? m.scenario_answers : []).map((a) => ({ ...a, name: m.name }))).sort((a, b) => String(b.when).localeCompare(String(a.when)));
      const by = new Map();
      for (const f of fbs) { const k = `${f.family ? `${f.family} · ` : ''}${f.product || 'Produit à confirmer'}`; if (!by.has(k)) by.set(k, []); by.get(k).push(f); }
      return `${lbl(`Retours reçus · ${fbs.length} retour${fbs.length > 1 ? 's' : ''}, ${ms.length} testeur${ms.length > 1 ? 's' : ''}`)}
        ${fbs.length ? [...by.entries()].map(([prod, list]) => `<div style="margin-top:10px"><div style="font-weight:600">${esc(prod)} · ${list.length}</div>${list.map((f) => `<div style="font-size:14px;line-height:1.5;margin-top:4px"><span style="color:var(--mute)">${esc(f.name || 'Testeur')} · ${esc(ago(f.when))} :</span> ${esc(f.answer)}</div>`).join('')}</div>`).join('') : '<p style="color:var(--mute)">Aucun retour pour l’instant.</p>'}`;
    }
    if (t.mode === 'scenario') {
      return `${lbl(`Participants · ${ms.length}`)}${ms.length ? ms.map((m) => `<div style="border-top:1px solid var(--line);padding:10px 0"><div style="font-weight:600">${esc(m.name || 'Sans prénom')} <span style="font-weight:400;color:var(--mute);font-size:13px">· ${esc(m.report ? 'Scénario terminé' : 'En cours')} · ${esc(ago(m.updated_at))}</span></div>${(Array.isArray(m.scenario_answers) ? m.scenario_answers : []).map((a) => `<div style="font-size:13.5px;line-height:1.45"><span style="color:var(--mute)">${esc(a.when || a.kind || '')} :</span> ${esc(a.answer)}</div>`).join('')}</div>`).join('') : '<p style="color:var(--mute)">Personne pour l’instant.</p>'}`;
    }
    const done = ms.filter((m) => m.report).length;
    return `${lbl(`Participants · ${ms.length}, dont ${done} démo${done > 1 ? 's' : ''} terminée${done > 1 ? 's' : ''}`)}
      ${ms.length ? ms.map((m) => `<div style="border-top:1px solid var(--line);padding:10px 0">
        <div style="font-weight:600">${esc(m.name || 'Sans prénom')} <span style="font-weight:400;color:var(--mute);font-size:13px">· ${esc(m.opted_out_at ? 'A écrit STOP' : m.report ? 'Démo terminée' : m.state === 'awaiting_blindspot' ? 'Arrêt à la dernière question' : 'Arrêt après l’accueil')} · ${esc(ago(m.updated_at))}${m.wants_contact_at ? ' · veut être recontacté' : ''}</span></div>
        ${lemoLines(m.report).map((l) => `<div style="font-size:13.5px;line-height:1.45"><strong>${esc(l.label)} :</strong> ${esc(l.text)}</div>`).join('')}</div>`).join('') : '<p style="color:var(--mute)">Personne pour l’instant.</p>'}`;
  };
  const one = (t) => {
    const link = `${base}/r/${t.code}`;
    return `<section class="card" style="margin-top:18px;max-width:760px">
      <div style="display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap"><h2 style="font-size:18px;font-weight:600">${esc(t.org)} <span style="font-size:12.5px;font-weight:600;background:#F1F1F3;border-radius:99px;padding:3px 9px;margin-left:6px">${esc(kind(t))}</span></h2>
        <a class="ghost small" href="/relances/${esc(t.id)}${t.mode === 'scenario' ? '/scenario' : ''}">Modifier</a></div>
      <div class="linkbox" style="margin-top:10px"><code>${esc(link)}</code><button class="wa small" type="button" data-copy="${esc(link)}">${icon('link', 16)} Copier</button><a class="ghost small" href="${esc(link)}?demo=1" target="_blank" rel="noopener">Aperçu</a></div>
      <details style="margin-top:14px"><summary style="cursor:pointer;font-weight:600">Le parcours</summary>
        <div style="display:flex;flex-direction:column;gap:6px;margin-top:10px">${parcours(t).join(arrow)}</div>
        ${lbl('Règles fixes')}
        <ul style="font-size:14px;line-height:1.6;padding-left:18px;color:#333">
          <li>STOP à tout moment : plus aucun message, réponses supprimées.</li>
          <li>Message hors sujet ou demande de contact : LEMO le dit et repose la question en cours.</li>
          <li>WhatsApp : LEMO ne peut écrire que dans les 24 h qui suivent le dernier message du participant.</li>
        </ul>
        <details style="margin-top:10px"><summary style="cursor:pointer;font-size:13.5px;color:#555">Pour la version plateforme (Riad)</summary>
          <ul style="font-size:13.5px;line-height:1.6;padding-left:18px;color:#333;margin-top:8px">
            <li>Réglages d’un test : table <code>relances</code> (mode <code>guided</code>) : <code>pain</code> (contexte), <code>moment_question</code>, <code>objective</code>, <code>last_question</code>, <code>example_story</code>, <code>quick_answer</code>, <code>outro</code>, <code>wa_message</code>, <code>cta_text</code>/<code>cta_label</code>/<code>cta_url</code>/<code>cta_echo</code>, <code>review_mode</code>, <code>feedback_mode</code>, <code>products</code>.</li>
            <li>Participants : table <code>members</code> (état, synthèse <code>report</code>, retours produits <code>scenario_answers</code>).</li>
            <li>Code : <code>relances.welcomeRelance</code> et <code>genericOptIn</code> (arrivée), <code>onboarding.receiveExperience</code>, <code>completeDemo</code>, <code>productFeedback</code> (parcours), <code>llm.genericProbe</code>, <code>experienceReport</code>, <code>cleanReview</code> (IA).</li>
          </ul>
        </details>
      </details>
      ${results(t)}
    </section>`;
  };
  const body = `${CARD_CSS}<div class="head"><div><h1>Tests personnalisés</h1><p class="sub">Une démo ou un test par entreprise (Simond, UTMB, Intersport…) : le lien, le parcours tel qu’il tourne, et ce qui remonte.</p></div>
    <a class="wa" href="/relances/new">${icon('plus', 16)} Nouveau test</a></div>
  ${tests.length ? tests.map(one).join('') : '<p style="margin-top:20px;color:var(--mute)">Aucun test pour l’instant.</p>'}`;
  return shell({ company, active: 'tests', todo, title: 'Tests personnalisés', body, script: CARD_SCRIPT });
}

// ---------- Illimités : qui peut inviter sans limite (les personnes invitées n'ont que 3 invitations) ----------
export function unlimitedView({ company, todo, people, saved, error }) {
  const row = (u) => `<div class="pr" style="cursor:default;grid-template-columns:minmax(0,1fr) auto">
      <div><div class="nm">${esc(u.name)}</div><div class="src">${esc(phoneFmt(u.phone))} · ${u.invite_code ? `démo faite${u.invited ? `, ${u.invited} personne${u.invited > 1 ? 's' : ''} invitée${u.invited > 1 ? 's' : ''}` : ''}` : 'pas encore fait la démo'}</div></div>
      <form method="post" action="/illimites/retirer" onsubmit="return confirm('Retirer ${esc(u.name).replace(/'/g, '’')} des illimités ?')"><input type="hidden" name="phone" value="${esc(u.phone)}"><button class="wa" type="submit" style="background:#fff;color:var(--ink);border:1px solid var(--line)">Retirer</button></form>
    </div>`;
  const body = `<div class="head"><div><h1>Invitations illimitées</h1><p class="sub">Ces personnes peuvent partager la démo sans limite. Les personnes qu’elles invitent n’ont que 3 invitations.</p></div></div>
  ${LIST_CSS}
  <div class="rows" style="margin-top:20px;max-width:640px">${people.length ? people.map(row).join('') : '<p style="padding:16px;color:var(--mute)">Personne pour l’instant.</p>'}</div>
  <form class="card form" method="post" action="/illimites" style="margin-top:16px;max-width:640px">
    ${saved ? '<p class="saved">Enregistré.</p>' : ''}${error ? `<p class="saved" style="background:#FDEBD8;color:#A4480B">${esc(error)}</p>` : ''}
    <div class="field"><label for="u_name">Prénom et nom</label><input id="u_name" name="name" required placeholder="Bruno Clément"></div>
    <div class="field"><label for="u_phone">Numéro WhatsApp</label><input id="u_phone" name="phone" inputmode="tel" required placeholder="+33 6 12 34 56 78"><p class="help">Format libre : +33 6…, 06…, ou un numéro étranger avec son indicatif.</p></div>
    <div><button class="wa" type="submit">${icon('plus', 16)} Ajouter</button></div>
  </form>`;
  return shell({ company, active: 'unlimited', todo, title: 'Illimités', body });
}

export function settingsView({ company, settings, saved, todo }) {
  const body = `<div class="head"><div><h1>Réglages</h1><p class="sub">Où vous recevez les alertes, et votre numéro.</p></div></div>
  <form class="card form" method="post" action="/settings" style="margin-top:24px">
    ${saved ? '<p class="saved">Enregistré.</p>' : ''}
    <div class="field"><label for="alert_email">E-mail d’alerte</label>
      <input id="alert_email" name="alert_email" type="email" value="${esc(settings.alert_email || '')}" placeholder="toi@exemple.fr" autocomplete="email">
      <p class="help">Un e-mail à chaque parcours terminé : prénom et qui l’a invité, jamais ce que la personne a confié.${settings.email_ready ? '' : ' L’envoi démarre une fois la clé Resend ajoutée sur Railway (variable RESEND_API_KEY).'}</p></div>
    <div class="field"><label for="owner_phone">Votre numéro WhatsApp</label>
      <input id="owner_phone" name="owner_phone" inputmode="tel" value="${esc((company.owner_phones || [])[0] || '')}" placeholder="33612345678">
      <p class="help">Format international, sans le +. Sert à retrouver votre lien d’invitation personnel.</p></div>
    <div><button class="wa" type="submit">Enregistrer</button></div>
  </form>
  <section class="card" style="margin-top:16px;max-width:560px">
    <h2 style="font-size:16px;font-weight:500;margin-bottom:12px">Notifications sur votre téléphone</h2>
    <div class="kv"><span>Appli</span><div>ntfy (gratuite, sans compte)</div>
      <span>Sujet à suivre</span><div>${settings.ntfy_topic ? `<code>${esc(settings.ntfy_topic)}</code>` : 'non configuré'}</div></div>
  </section>
  <section class="card" style="margin-top:16px;max-width:560px">
    <h2 style="font-size:16px;font-weight:500;margin-bottom:12px">Compte</h2>
    <div class="kv"><span>Identifiant</span><div>${esc(company.admin_email)}</div>
      <span>Mot de passe</span><div>variable ADMIN_PASSWORD sur Railway</div>
      <span>Invitations</span><div>${settings.invites_per_member} par nouvel early adopter, à ajuster personne par personne</div></div>
  </section>`;
  return shell({ company, active: 'settings', todo, title: 'Réglages', body });
}

// ---------- Architecture : le schéma des deux parcours, façon WhatsApp ----------
// Chaque étape est un écran de téléphone avec les vrais messages, reliées par des flèches.
// Les textes variables (secteurs, nombre d'invitations, prénom du fondateur) viennent des réglages en ligne.
const ARCH_CSS = `
.archhead{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;flex-wrap:wrap}
.legend{display:flex;gap:14px;flex-wrap:wrap;margin-top:14px;font-size:13px;color:#444}
.legend i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:6px;vertical-align:-1px}
.lanes{display:grid;grid-template-columns:1fr 1fr;gap:28px;margin-top:22px;align-items:start}
.lane{border:1px solid var(--line);border-radius:18px;padding:20px 18px;background:#fff}
.lane>h2{font-size:18px;font-weight:600;display:flex;align-items:center;gap:10px}
.lane>h2 .tag{font-size:11px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;border-radius:99px;padding:3px 10px;color:#fff}
.lane.p .tag{background:#1A1A1A}.lane.r .tag{background:#E8856B}
.lane>p.lead{color:var(--mute);font-size:13px;margin-top:6px}
.step{display:grid;grid-template-columns:224px 1fr;gap:16px;align-items:center;margin-top:6px}
.step .txt .n{display:inline-grid;place-items:center;width:24px;height:24px;border-radius:50%;background:#1A1A1A;color:#fff;font-size:12px;font-weight:600;margin-right:6px}
.lane.r .step .txt .n{background:#E8856B}
.step .txt h3{display:inline;font-size:14px;font-weight:600}
.step .txt p{font-size:13px;color:#444;margin-top:6px;line-height:1.45}
.ai{display:inline-block;margin-top:6px;font-size:11px;font-weight:500;color:#2F3DA8;background:#F0F2FF;border-radius:99px;padding:2px 8px}
.free{display:inline-block;margin-top:6px;font-size:11px;font-weight:500;color:#1E8A63;background:#E8F7F0;border-radius:99px;padding:2px 8px}
.arrow{display:grid;grid-template-columns:224px 1fr;gap:16px;height:34px}
.arrow svg{justify-self:center}
.ph{width:224px;border:7px solid #1A1A1A;border-radius:28px;overflow:hidden;background:#EFEAE2;box-shadow:0 6px 18px rgba(0,0,0,.08)}
.ph .wh{display:flex;align-items:center;gap:8px;background:#008069;color:#fff;padding:9px 10px;font-size:12px;font-weight:600}
.ph .wh .av{width:22px;height:22px;border-radius:50%;background:#fff;color:#1A1A1A;display:grid;place-items:center;font-size:8px;font-weight:700}
.ph .wh small{display:block;font-weight:400;opacity:.8;font-size:10px}
.ph .ch{padding:8px;display:flex;flex-direction:column;gap:5px;min-height:96px}
.bb{max-width:88%;border-radius:8px;padding:6px 8px;font-size:10.5px;line-height:1.35;position:relative;box-shadow:0 1px .5px rgba(0,0,0,.12)}
.bb.in{align-self:flex-start;background:#fff}
.bb.out{align-self:flex-end;background:#D9FDD3}
.bb b{font-weight:700}
.bb .btn{display:block;margin:6px -8px -6px;border-top:1px solid #EEE;text-align:center;color:#027EB5;font-weight:600;padding:5px 0}
.bb .re{position:absolute;bottom:-9px;right:6px;background:#fff;border-radius:99px;font-size:10px;padding:0 4px;box-shadow:0 1px 2px rgba(0,0,0,.15)}
.bb.out .re{right:auto;left:6px}
.ph.web{background:#fff}.ph.web .pg{padding:16px 12px 18px;text-align:center}
.ph.web .lg{font-weight:800;letter-spacing:-.03em;font-size:15px;text-align:left}
.ph.web .orb{width:62px;height:62px;margin:12px auto 8px;border-radius:50%;background:radial-gradient(circle at 35% 35%,#6B7CFF33,#1A1A1A22 60%,transparent 62%),radial-gradient(#1A1A1A55 1px,transparent 1.5px) 0 0/7px 7px}
.ph.web .tt{font-size:12px;font-weight:600;line-height:1.3}
.ph.web .cta{margin-top:10px;background:#1A1A1A;color:#fff;border-radius:5px;padding:7px;font-size:10px}
.ph.crm{background:#FAFAFA}.ph.crm .pg{padding:12px}
.ph.crm .row1{font-size:11px;font-weight:600;margin-bottom:8px}
.ph.crm .it{background:#fff;border:1px solid #E9E9EC;border-radius:8px;padding:8px;font-size:10px;margin-top:6px}
.ph.crm .it .wa{display:block;margin-top:6px;background:#1A1A1A;color:#fff;border-radius:6px;text-align:center;padding:5px;font-size:10px}
.ph.crm .nt{background:#1A1A1A;color:#fff;border-radius:10px;padding:8px;font-size:10px}
.rulesgrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-top:14px}
.rulesgrid .card{padding:14px 16px}.rulesgrid h4{font-size:13px;font-weight:600}.rulesgrid p{font-size:12.5px;color:#444;margin-top:4px;line-height:1.45}
@media (max-width:1250px){.lanes{grid-template-columns:1fr}}
@media (max-width:640px){.step,.arrow{grid-template-columns:1fr}.step .ph{justify-self:center}.arrow svg{justify-self:center}.rulesgrid{grid-template-columns:1fr}}
@media print{.side,.top,.ghost{display:none!important}.main{padding:0}.lanes{grid-template-columns:1fr 1fr}.lane,.ph{break-inside:avoid}}
`;

const ARROW = `<div class="arrow"><svg width="24" height="34" viewBox="0 0 24 34" aria-hidden="true"><line x1="12" y1="2" x2="12" y2="26" stroke="#B5B5BD" stroke-width="2" stroke-dasharray="3 3"/><path d="M5 22l7 9 7-9" fill="none" stroke="#B5B5BD" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg><span></span></div>`;
const wa = (title, sub, chat) => `<div class="ph"><div class="wh"><div class="av">Lemo</div><div>${title}<small>${sub}</small></div></div><div class="ch">${chat}</div></div>`;
const lemo = (html, btn = '', re = '') => `<div class="bb in">${html}${btn ? `<span class="btn">${btn}</span>` : ''}${re}</div>`;
const me = (html, re = '') => `<div class="bb out">${html}${re ? `<span class="re">${re}</span>` : ''}</div>`;
const stepHtml = (n, title, text, phone, badge = '') => `<div class="step">${phone}<div class="txt"><span class="n">${n}</span><h3>${title}</h3><p>${text}</p>${badge}</div></div>`;

export function architectureView({ company, todo, a }) {
  const f = esc(a.founderName);
  const sectors = a.sectors.map((x) => esc(x.title));
  const P = [
    stepHtml(1, 'Le lien d’invitation', `Vous l’envoyez. La page s’ouvre, la personne tape son prénom, WhatsApp s’ouvre avec « Hey LEMO, c’est Claire ! ».`,
      `<div class="ph web"><div class="pg"><div class="lg">Lemo</div><div class="orb"></div><div class="tt">Bienvenue, ${f}<br>vous invite sur LEMO.</div><div class="cta">Commencer</div></div></div>`),
    stepHtml(2, 'Accueil et secteur', `Trois messages courts (ce qu’est LEMO, ${a.invites} invitations, confidentialité et STOP), puis un choix en une touche.`,
      wa('LEMO', 'compte professionnel', lemo('Bonjour Claire. Je suis LEMO, le moteur d’analyse émotionnelle en temps réel…') + lemo('Pour que la démo vous parle, vous l’imaginez plutôt pour :', sectors.join(' · ')))),
    stepHtml(3, 'Le moment raconté', 'Par écrit ou en vocal. LEMO pose 👍, puis une relance qui va chercher l’angle mort.',
      wa('LEMO', 'en train d’écrire…', me('Hier, check-in à l’hôtel : 20 min d’attente, puis un réceptionniste adorable.', '👍') + lemo('À quel instant précis votre ressenti a-t-il basculé ?')), '<span class="ai">1 appel IA</span>'),
    stepHtml(4, 'La synthèse', `La personne répond (LEMO pose 😊), puis reçoit : Vu par LEMO, Enquête de satisfaction à J+4, La différence.`,
      wa('LEMO', 'en ligne', me('Quand il m’a surclassée sans que je demande.', '😊') + lemo('<b>Vu par LEMO, à chaud</b><br><b>Ressenti :</b> agacement, puis gratitude.<br><b>Angle mort :</b> l’attente au parking.')), '<span class="ai">1 appel IA</span>'),
    stepHtml(5, 'Créer sa campagne', 'Elle donne un sujet en une phrase. LEMO rédige la question et le message à transférer à une ou plusieurs personnes (5 au maximum).',
      wa('LEMO', 'en ligne', lemo('Merci Claire. Vos 5 invitations sont débloquées…', 'Créer ma campagne') + me('L’arrivée de mes clients à l’hôtel') + lemo('<b>Votre campagne est prête</b>', '↗ Envoyer la campagne')), '<span class="ai">1 appel IA</span>'),
    stepHtml(6, 'Ses clients répondent', 'Chacun ouvre le lien, répond à la question et à une relance. Son numéro n’est jamais transmis.',
      wa('LEMO', 'chez un client de Claire', lemo('Bonjour, je suis LEMO. Claire aimerait votre ressenti, à chaud.') + me('Accueil parfait, mais le parking était introuvable.', '👍')), '<span class="ai">2 appels IA par réponse</span>'),
    stepHtml(7, 'Les retours arrivent', 'Claire reçoit chaque retour dans son WhatsApp, quelques minutes après.',
      wa('LEMO', 'en ligne', lemo('<b>Retour 1 · Arrivée à l’hôtel</b><br><b>Ressenti :</b> satisfaction, puis agacement.<br><b>Angle mort :</b> la signalétique du parking.'))),
    stepHtml(8, 'Fin de démo, et vous', `Tout nouveau message reçoit la fin de démo, sans IA. « Contacter LEMO » ouvre votre WhatsApp. Vous êtes alerté et la retrouvez sur la Homepage.`,
      `<div class="ph crm"><div class="pg"><div class="nt">🔔 LEMO : Claire a terminé son parcours</div><div class="row1" style="margin-top:10px">Homepage · À recontacter</div><div class="it"><b>Claire</b> · Expérience client<br>Angle mort : l’attente au parking<span class="wa">Écrire sur WhatsApp</span></div></div></div>`, '<span class="free">0 appel IA</span>'),
  ];
  const R = [
    stepHtml(1, 'Vous préparez le compte', 'Dans l’onglet Relances : organisation, prénom, son public, ce que vous savez. LEMO rédige les questions, vous pouvez les modifier.',
      `<div class="ph crm"><div class="pg"><div class="row1">Relances</div><div class="it"><b>UTMB</b> · David<br>Public : les bénévoles<span class="wa">Envoyer le lien</span></div><div class="it"><b>Accor Arena</b> · Maximilien<br>Public : les invités VIP en loge</div></div></div>`, '<span class="ai">1 appel IA à la création</span>'),
    stepHtml(2, 'Son lien unique', 'Envoyé depuis votre WhatsApp, message prêt. Un clic : on connaît déjà son prénom.',
      `<div class="ph web"><div class="pg"><div class="lg">Lemo</div><div class="orb"></div><div class="tt">Bonjour David,<br>${f} vous a préparé<br>une démo LEMO.</div><div class="cta">Commencer</div></div></div>`),
    stepHtml(3, 'Sa démo, sur son monde', 'Accueil à son nom et à celui de son organisation, puis une question pensée pour lui, la relance et la synthèse.',
      wa('LEMO', 'en ligne', lemo('Bonjour David. Florio vous a préparé cette démo pour UTMB.') + lemo('Pensez à la dernière édition : quel moment vous a le plus marqué ?') + me('Le départ de Chamonix, de nuit…', '👍')), '<span class="ai">2 appels IA</span>'),
    stepHtml(4, 'La campagne déjà prête', 'Pas de sujet à trouver : la question pour son public est rédigée d’avance. Il l’envoie en une touche.',
      wa('LEMO', 'en ligne', lemo('<b>À vous de le faire vivre</b><br><b>Pour :</b> les bénévoles<br><b>La question :</b> « Repensez à la dernière édition… »', '↗ Envoyer la campagne'))),
    stepHtml(5, 'Ses bénévoles répondent', 'Leurs retours arrivent dans son WhatsApp ; le compte avance dans l’onglet Relances : lien ouvert, démo terminée, retours reçus.',
      wa('LEMO', 'en ligne', lemo('<b>Retour 1 · Édition UTMB</b><br><b>Ressenti :</b> fatigue, puis fierté.<br><b>Angle mort :</b> la relève de nuit au ravitaillement.')), '<span class="ai">2 appels IA par réponse</span>'),
    stepHtml(6, 'Contact direct', 'Pas d’invitations en cascade : la fin propose seulement « Contacter LEMO ». Vous le rappelez avec ses retours en main.',
      wa('LEMO', 'en ligne', lemo('Votre démo LEMO est terminée, merci pour ces échanges.', '↗ Contacter LEMO')), '<span class="free">0 appel IA</span>'),
  ];
  const lane = (cls, tag, title, lead, steps) => `<section class="lane ${cls}"><h2><span class="tag">${tag}</span>${title}</h2><p class="lead">${lead}</p>${steps.join(ARROW)}</section>`;
  const body = `<style>${ARCH_CSS}</style>
  <div class="archhead"><div><h1>Architecture</h1><p class="sub">Les deux parcours LEMO, écran par écran. À jour avec ce qui tourne en ligne.</p></div>
    <button class="ghost" type="button" onclick="window.print()">Imprimer ou PDF</button></div>
  <div class="legend"><span><i style="background:#fff;border:1px solid #DDD"></i>Message de LEMO</span><span><i style="background:#D9FDD3"></i>Message de la personne</span><span><i style="background:#F0F2FF"></i>Appel à l’IA (coût)</span><span><i style="background:#E8F7F0"></i>Gratuit</span></div>
  <div class="lanes">
    ${lane('p', 'Prospection', 'Un dirigeant de votre réseau', `Exemple : Claire, directrice d’hôtel, reçoit le lien de ${f}.`, P)}
    ${lane('r', 'Relance', 'Un compte que vous visez', 'Exemple : David, UTMB, reçoit une démo préparée pour lui.', R)}
  </div>
  <h2 style="font-size:16px;font-weight:600;margin-top:28px">Les règles qui valent partout</h2>
  <div class="rulesgrid">
    <div class="card"><h4>Le ton</h4><p>Vouvoiement dans tous les messages. Deux réactions seulement : 👍 sur le premier récit, 😊 (ou 🙏) sur la réponse à la relance. Les « … » restent affichés pendant que LEMO réfléchit.</p></div>
    <div class="card"><h4>Les limites</h4><p>Une démo et une campagne par personne, ${a.invites} réponses au maximum par campagne. Après la démo, plus aucun appel à l’IA.</p></div>
    <div class="card"><h4>La confidentialité</h4><p>Le numéro d’un participant n’est jamais transmis au dirigeant et il est effacé à la fin. STOP arrête tout et efface les réponses.</p></div>
    <div class="card"><h4>Vos alertes</h4><p>Une notification à chaque démo terminée, sans aucun détail confié. La personne apparaît sur la Homepage, à recontacter.</p></div>
    <div class="card"><h4>Les coûts</h4><p>Une démo complète avec 5 retours : environ 14 appels à l’IA. WhatsApp : 1 000 messages gratuits par mois. Détail dans l’onglet Coûts.</p></div>
    <div class="card"><h4>Moins de ${a.thinWords} mots ?</h4><p>Si la réponse est trop courte, LEMO le dit et montre son analyse sur un exemple universel, pour que la démo garde son effet.</p></div>
  </div>`;
  return shell({ company, active: 'architecture', todo, title: 'Architecture', body });
}

// Page de connexion aux couleurs de LEMO.
export function loginView({ error = '', logo }) {
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#FFFFFF">${APP_ICONS}<title>Connexion · Démo LEMO</title>
<style>
@font-face{font-family:'Montserrat';font-style:normal;font-weight:100 900;font-display:swap;src:url(/public/montserrat.woff2) format('woff2')}
*{box-sizing:border-box;margin:0;padding:0}
html,body{height:100%;background:#fff;color:#1A1A1A}
body{font-family:'Montserrat',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;-webkit-font-smoothing:antialiased;display:flex;align-items:center;justify-content:center;padding:24px}
.box{width:100%;max-width:360px;text-align:center}
.logo{color:#1A1A1A;display:inline-block}.logo svg{height:34px;width:auto;display:block}
h1{margin-top:36px;font-size:24px;font-weight:600;letter-spacing:-.02em}
p.sub{margin-top:8px;color:#555;font-size:14px}
form{margin-top:28px;display:grid;gap:10px;text-align:left}
label{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
input{width:100%;height:50px;border:1px solid #D8D8D8;border-radius:10px;padding:0 16px;font:500 16px 'Montserrat',sans-serif;color:#1A1A1A;outline:3px solid transparent;transition:border-color .16s,outline-color .16s}
input::placeholder{color:#767676;font-weight:400}
input:focus{border-color:#1A1A1A;outline-color:rgba(107,124,255,.18)}
button{margin-top:6px;height:50px;border:0;border-radius:6px;background:#1A1A1A;color:#fff;font:500 15px 'Montserrat',sans-serif;cursor:pointer;transition:background .14s}
button:hover{background:#6B7CFF}
.err{margin-top:14px;color:#C44033;font-size:14px}
</style></head><body>
<main class="box">
  <span class="logo" aria-label="LEMO">${logo}</span>
  <h1>Connexion</h1>
  <p class="sub">Votre espace Démo LEMO.</p>
  <form method="post" action="/login">
    <label for="email">E-mail</label><input id="email" name="email" type="email" placeholder="E-mail" required autocomplete="username">
    <label for="password">Mot de passe</label><input id="password" name="password" type="password" placeholder="Mot de passe" required autocomplete="current-password">
    <button type="submit">Se connecter</button>
  </form>
  ${error ? `<p class="err">${esc(error)}</p>` : ''}
</main>
</body></html>`;
}


// Page ouverte par un participant (lien transféré par un dirigeant) : aperçu WhatsApp clair, puis WhatsApp aussitôt.
export function campaignPage({ campaign: c, wa, base }) {
  const title = `${c.leader || 'On'} vous demande votre avis`;
  const desc = 'Deux petites questions, une minute, sur WhatsApp. Par écrit ou en vocal.';
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#FFFFFF">${APP_ICONS}<title>${esc(title)}</title>
<meta property="og:type" content="website"><meta property="og:site_name" content="LEMO">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${esc(base)}/public/lemo-thumb.png"><meta property="og:image:width" content="200"><meta property="og:image:height" content="200">
<meta name="twitter:card" content="summary">
<style>
@font-face{font-family:'Montserrat';font-style:normal;font-weight:100 900;font-display:swap;src:url(/public/montserrat.woff2) format('woff2')}
*{box-sizing:border-box;margin:0;padding:0}html,body{height:100%;background:#fff;color:#1A1A1A}
body{font-family:'Montserrat',-apple-system,sans-serif;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center}
h1{font-size:22px;font-weight:600;letter-spacing:-.02em;margin-top:10px}p{color:#555;margin-top:10px;font-size:15px}
a.b{display:inline-block;margin-top:26px;background:#1A1A1A;color:#fff;text-decoration:none;border-radius:6px;padding:14px 22px;font-weight:500}
</style></head><body><main>
<h1>${esc(title)}</h1><p>${esc(desc)}</p><a class="b" href="${esc(wa)}">Ouvrir WhatsApp</a>
</main><script>location.replace(${JSON.stringify(wa).replace(/</g, '\\u003c')})</script></body></html>`;
}


// ---------- Relances : comptes préparés un par un (UTMB, Accor Arena…) ----------
const KIND_LABEL = { message: 'Message', question: 'Question', buttons: 'Boutons', multi: 'Choix multiples', followup: 'Relance LEMO', note: 'Repère' };
function stepsList(steps) {
  return `<ol class="steps-mini">${(steps || []).map((s) => `<li><span class="k k-${esc(s.kind)}">${esc(KIND_LABEL[s.kind] || s.kind)}</span>${s.when ? ` <em>${esc(s.when)}</em>` : ''}<br>${esc(s.text)}${(s.kind === 'buttons' || s.kind === 'multi') && s.options?.length ? `<br><span class="opts">${s.options.map((o) => `[${esc(o)}]`).join(' ')}</span>` : ''}</li>`).join('')}</ol>`;
}
function relanceStatus(r) {
  if (r.draft) return ['wip', 'Brouillon'];
  if (r.contacted_lemo) return ['done', 'A contacté LEMO'];
  if (r.answers) return ['done', `${r.answers} retour${r.answers > 1 ? 's' : ''} reçu${r.answers > 1 ? 's' : ''}`];
  if (r.forwarded) return ['todo', 'Campagne transférée'];
  if (r.member_state === 'experienced') return ['todo', 'Démo terminée'];
  if (r.member_id) return ['wip', 'Démo en cours'];
  if (r.opened_at) return ['wip', 'Lien ouvert'];
  return ['', 'Pas encore envoyé'];
}


export function relanceFormView({ company, r = {}, error = '', todo, note = '', questions = [] }) {
  const f = (name, label, help = '', type = 'input', ph = '') => `<div class="field"><label for="${name}">${label}</label>
    ${type === 'textarea' ? `<textarea id="${name}" name="${name}" rows="3" placeholder="${esc(ph)}" style="width:100%;border:1px solid var(--line);border-radius:10px;padding:11px 12px;font:inherit;font-size:15px">${esc(r[name] || '')}</textarea>` : `<input id="${name}" name="${name}" value="${esc(r[name] || '')}" placeholder="${esc(ph)}">`}
    ${help ? `<p class="help">${help}</p>` : ''}</div>`;
  const body = `<div class="head"><div><h1>${r.id ? `Modifier · ${esc(r.org)}` : 'Ajouter un compte'}</h1><p class="sub">Le plus simple : racontez le compte à l’assistant, il remplit tout. Vous relisez ensuite chaque champ.</p></div></div>
  <form class="card form" method="post" action="/relances/assist" style="margin-top:24px;max-width:none;background:#F7F8FF;border-color:#DADFFF" id="assist">
    ${r.id ? `<input type="hidden" name="id" value="${esc(r.id)}">` : ''}
    <div class="field"><label for="notes">${r.id ? 'Compléter avec l’assistant' : 'Racontez-moi le compte'}</label>
      <textarea id="notes" name="notes" rows="5" placeholder="Tapez ou dictez en vrac. Ex : Théo Le Dortz, responsable marketing digital à la Plenitude Arena, 06 47 88 73 57. Son problème : les VIP invités par les marques en loge, personne n’a leurs coordonnées. Idée : la marque leur envoie un lien WhatsApp avec les dernières infos de la soirée…" style="width:100%;border:1px solid var(--line);border-radius:10px;padding:11px 12px;font:inherit;font-size:15px;background:#fff"></textarea>
      <p class="help">L’assistant remplit toute la fiche et propose le scénario. Il n’invente aucun fait : ce qui manque, il vous le demande. Rien n’est envoyé à personne.</p></div>
    <div><button class="wa" type="submit" id="assist-go">Remplir avec l’assistant</button></div>
  </form>
  ${note ? `<p class="card" style="margin-top:16px;background:#F2FBF5;border-color:#BFE6CB">${esc(note)}${r.id ? ` <a href="/relances/${esc(r.id)}/scenario">Voir le scénario</a>` : ''}</p>` : ''}
  ${questions.length ? `<div class="card" style="margin-top:12px;background:#FFF7F3;border-color:#F6C9B8"><strong>L’assistant vous demande</strong><ul style="margin:6px 0 0 18px">${questions.map((q) => `<li>${esc(q)}</li>`).join('')}</ul><p class="note">Répondez dans la case ci-dessus, il complétera la fiche.</p></div>` : ''}
  <form class="card form" method="post" action="${r.id ? `/relances/${esc(r.id)}` : '/relances'}" style="margin-top:24px">
    ${error ? `<p style="color:var(--red-ink)">${esc(error)}</p>` : ''}
    ${f('org', 'Organisation', '', 'input', 'UTMB')}
    ${f('first_name', 'Prénom de la personne', '', 'input', 'David')}
    ${f('role', 'Rôle', 'Facultatif.', 'input', 'Directeur de l’expérience')}
    ${f('phone', 'Son numéro WhatsApp', 'Facultatif, format international sans le + : pour lui envoyer le lien en une touche.', 'input', '33612345678')}
    ${f('audience', 'Son public pour la campagne', 'À qui il fera vivre LEMO : ses bénévoles, ses invités VIP, son équipe…', 'input', 'les bénévoles et les professionnels du territoire')}
    ${f('pain', 'Sa douleur et ce qui compte pour lui', 'Lu par l’IA pendant toute sa démo : elle oriente la relance, relie sa synthèse à cet enjeu et lit les retours de sa campagne sous cet angle. N’écrivez rien que vous ne lui diriez pas en face.', 'textarea', 'Ex : atteindre les invités VIP des marques en loge, dont personne n’a les coordonnées. Prétexte : la marque leur envoie un lien WhatsApp avec les dernières infos de la soirée.')}
    ${f('context', 'Notes internes', 'Jamais lues pendant la démo : historique, prochaines étapes, précautions.', 'textarea', 'Échanges, montant, qui est dans la boucle…')}
    ${f('moment_question', 'Question qui ouvre sa démo', 'Vide = rédigée par LEMO.', 'textarea')}
    ${f('campaign_title', 'Titre de la campagne', 'Vide = rédigé par LEMO.')}
    ${f('campaign_subject', 'Sujet dans le message transféré', 'Ex : « votre dernière soirée en loge à l’Accor Arena ». Vide = rédigé par LEMO.')}
    ${f('campaign_question', 'Question posée à son public', 'Vide = rédigée par LEMO.', 'textarea')}
    ${f('campaign_pitch', 'Pourquoi cette campagne', 'Une ou deux phrases affichées sous la campagne, qui la relient à sa douleur. Vide = rédigée par LEMO si la douleur est remplie.', 'textarea')}
    <div><button class="wa" type="submit">${r.id ? 'Enregistrer' : 'Créer la relance'}</button> <a class="ghost" href="/relances" style="margin-left:8px">Annuler</a></div>
  </form>`;
  const script = `document.getElementById('assist').addEventListener('submit',function(){var b=document.getElementById('assist-go');b.textContent='L’assistant remplit la fiche…';b.disabled=true});`;
  return shell({ company, active: 'relances', todo, title: 'Relances', body, script });
}


// ---------- Coûts ----------
const usd = (n, d = 2) => `${(n || 0).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d })} $`;
const num = (n) => (n || 0).toLocaleString('fr-FR');

export function costsView({ company, todo, c }) {
  const w = c.whatsapp;
  const pct = Math.min(100, (w.sent / Math.max(1, w.free)) * 100);
  const body = `<div class="head"><div><h1>Coûts</h1><p class="sub">Ce que LEMO vous coûte en ${esc(c.month)}, en dollars (facturation Anthropic et Kapso).</p></div></div>
  <section class="stats">
    <div class="card stat"><div class="label">Total du mois</div><div class="value">${usd(c.total)}</div><div class="hint">IA + WhatsApp</div></div>
    <div class="card stat"><div class="label">IA (API Claude)</div><div class="value">${usd(c.ai.usd)}</div><div class="hint">${num(c.ai.calls)} appel${c.ai.calls > 1 ? 's' : ''}</div></div>
    <div class="card stat"><div class="label">WhatsApp (Kapso)</div><div class="value">${usd(w.kapso ? w.kapso.usd : w.estimate)}</div><div class="hint">${w.kapso ? 'frais enregistrés par Kapso' : 'estimation'}</div></div>
    <div class="card stat"><div class="label">Coût IA par démo</div><div class="value">${c.perDemo === null ? '–' : usd(c.perDemo, 3)}</div><div class="hint">${c.demos} démo${c.demos > 1 ? 's' : ''} terminée${c.demos > 1 ? 's' : ''} ce mois</div></div>
  </section>
  <section class="card" style="margin-top:16px">
    <h2 style="font-size:16px;font-weight:500">WhatsApp : messages gratuits du mois</h2>
    <p class="sub" style="font-size:13px">Meta offre ${num(w.free)} messages de service par mois au numéro LEMO. Les réactions et les « … » d’écriture sont gratuits et ne comptent pas.</p>
    <div style="margin-top:14px;height:12px;border-radius:6px;background:#EEF0F4;overflow:hidden"><div style="height:100%;width:${pct}%;background:${w.over ? '#E8856B' : 'var(--blue)'}"></div></div>
    <div class="kv" style="margin-top:14px"><span>Messages envoyés</span><div><strong>${num(w.sent)}</strong> sur ${num(w.free)} gratuits</div>
      <span>Reste gratuit</span><div>${num(Math.max(0, w.free - w.sent))} message${w.free - w.sent > 1 ? 's' : ''}</div>
      <span>Au-delà</span><div>${w.over ? `${num(w.over)} message${w.over > 1 ? 's' : ''} × ${usd(w.rate)} ≈ <strong>${usd(w.estimate)}</strong>` : `rien à payer pour l’instant (environ ${usd(w.rate)} par message ensuite)`}</div>
      <span>Messages reçus</span><div>${num(w.received)} (gratuits)</div>
      <span>Frais Kapso enregistrés</span><div>${w.kapso ? `${usd(w.kapso.usd)}${w.kapso.billable !== null ? ` · ${num(w.kapso.billable)} message${w.kapso.billable > 1 ? 's' : ''} facturé${w.kapso.billable > 1 ? 's' : ''}` : ''}` : 'indisponibles pour l’instant (estimation ci-dessus)'}</div></div>
  </section>
  <section class="card" style="margin-top:16px">
    <h2 style="font-size:16px;font-weight:500">IA : à quoi servent les appels</h2>
    <p class="sub" style="font-size:13px">Claude Opus 5.5 : 4 $ par million de jetons lus, 20 $ par million écrits. ${num(c.ai.input)} jetons lus et ${num(c.ai.output)} écrits ce mois-ci.</p>
    <div style="margin-top:8px">${c.ai.byPurpose.length ? c.ai.byPurpose.map((r) => `<div class="frow" style="grid-template-columns:1fr auto 90px"><span>${esc(r.purpose)}</span><div class="mute" style="font-size:13px">${num(r.calls)} appel${r.calls > 1 ? 's' : ''}</div><strong>${usd(r.usd, 3)}</strong></div>`).join('') : '<p class="mute" style="padding:10px 0">Aucun appel ce mois-ci.</p>'}</div>
  </section>
  <p class="note" style="margin-top:14px">Suivi de l’IA depuis le ${c.allTime.since ? new Date(c.allTime.since).toLocaleDateString('fr-FR') : 'prochain appel'} (${usd(c.allTime.usd)} au total) : les appels plus anciens ne sont pas comptés ici. L’hébergement Railway et l’abonnement Kapso ne sont pas inclus.</p>`;
  return shell({ company, active: 'costs', todo, title: 'Coûts', body });
}

// ---------- Relance : scénario sur mesure (le prospect vit l'expérience de son public) ----------
const waFmt = (t) => esc(t).replace(/\*([^*\n]+)\*/g, '<b>$1</b>').replace(/(^|\s)_([^_\n]+)_/g, '$1<i>$2</i>').replace(/\n/g, '<br>');
const SCN_CSS = `
.scn{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:20px;margin-top:24px;align-items:start}
.scn textarea,.scn select,.scn input{width:100%;border:1px solid var(--line);border-radius:10px;padding:10px 12px;font:inherit;font-size:14px;background:#fff}
.scn .field{margin-top:14px}.scn h2{font-size:16px;font-weight:500}
.step{border:1px solid var(--line);border-radius:12px;padding:12px;margin-top:10px;background:#fff}
.step .top{display:grid;grid-template-columns:28px 1fr 150px auto;gap:8px;align-items:center}
.step .n{width:24px;height:24px;border-radius:50%;background:#F1F2F6;display:grid;place-items:center;font-size:12px;font-weight:600}
.step.q .n{background:#1A1A1A;color:#fff}
.step textarea{margin-top:8px;min-height:70px}
.step .tools{display:flex;gap:4px}.step .tools button{border:1px solid var(--line);background:#fff;border-radius:8px;width:30px;height:30px;cursor:pointer}
.mode{display:flex;gap:8px;flex-wrap:wrap}.mode label{border:1px solid var(--line);border-radius:99px;padding:7px 14px;font-size:14px;cursor:pointer}
.mode input{width:auto;margin-right:6px}
.ask{background:#FFF7F3;border:1px solid #F6C9B8;border-radius:12px;padding:12px 14px;margin-top:14px;font-size:14px}
.ask li{margin:4px 0 0 18px}
.ok{background:#F2FBF5;border:1px solid #BFE6CB;border-radius:12px;padding:10px 14px;margin-top:14px;font-size:14px}
.badge{display:inline-block;border-radius:99px;padding:3px 10px;font-size:12px;font-weight:600;background:#F1F2F6}
.badge.on{background:#1A1A1A;color:#fff}
.scn-bar{display:flex;gap:8px;flex-wrap:wrap;margin-top:18px}
.wa-ph{position:sticky;top:16px;border-radius:28px;border:8px solid #1A1A1A;background:#EFE7DE;overflow:hidden}
.wa-ph .hd{background:#075E54;color:#fff;padding:10px 12px;font-size:13px;font-weight:600}
.wa-ph .bd{padding:10px;max-height:620px;overflow:auto;display:flex;flex-direction:column;gap:6px}
.wa-ph .b{background:#fff;border-radius:8px;padding:7px 9px;font-size:12.5px;line-height:1.4;max-width:88%;box-shadow:0 1px 1px rgba(0,0,0,.08)}
.wa-ph .b.me{align-self:flex-end;background:#DCF8C6;color:#555;font-style:italic}
.wa-ph .sys{align-self:center;background:#FFF5C4;border-radius:6px;font-size:11px;padding:4px 8px;color:#555}
.wa-ph .b.ai{background:#F7F8FF;border:1px dashed #B9C2FF}
.wa-ph .btns{display:grid;gap:4px;margin:7px -9px -7px;border-top:1px solid #EEE;padding:5px 0}.wa-ph .btns span{text-align:center;color:#027EB5;font-weight:600;font-size:12px}
@media (max-width:900px){.scn{grid-template-columns:1fr}.wa-ph{position:static}.step .top{grid-template-columns:28px 1fr}.step .top select,.step .tools{grid-column:2}}`;

function phonePreview(r) {
  const steps = Array.isArray(r.scenario) ? r.scenario : [];
  if (!steps.length) return '<div class="sys">Le parcours apparaîtra ici</div>';
  const who = esc(r.first_name || 'le prospect');
  return steps.map((s) => {
    const when = s.when ? `<div class="sys">${esc(s.when)}</div>` : '';
    if (s.kind === 'note') return `<div class="sys">${esc(s.text)}</div>`;
    if (s.kind === 'followup') return `${when}<div class="b ai"><b>Relance écrite en direct par LEMO</b><br><i>${esc(s.text)}</i></div><div class="b me">Réponse de ${who}…</div>`;
    if (s.kind === 'multi') return `${when}<div class="b">${waFmt(s.text)}<br><br>${(s.options || []).map((o, i) => `${i + 1}. ${esc(o)}`).join('<br>')}</div><div class="b me">Numéros choisis par ${who}…</div>`;
    const btns = s.kind === 'buttons' && s.options?.length ? `<div class="btns">${s.options.map((o) => `<span>${esc(o)}</span>`).join('')}</div>` : '';
    return `${when}<div class="b">${waFmt(s.text)}${btns}</div>${['question', 'buttons'].includes(s.kind) ? `<div class="b me">${s.kind === 'buttons' ? 'Choix' : 'Réponse'} de ${who}…</div>` : ''}`;
  }).join('')
    + (r.outro
      ? `<div class="sys">Fin automatique</div><div class="b"><b>Fin de la simulation. Ce que ${esc(r.org)} a capté :</b><br>Ressenti, angle mort, citation, son choix.<br><br>${waFmt(r.outro)}<div class="btns"><span>On en parle ?</span></div></div>`
      : `<div class="sys">Fin automatique</div><div class="b"><b>Ce que ${esc(r.org)} aurait capté</b><br>Ressenti, bascule, angle mort, et ce que la marque aurait pu en faire.</div><div class="b"><b>Et vous, ${who} ?</b><br>Son avis sur la démo, puis le bouton « Contacter LEMO ».</div>`);
}

export function scenarioView({ company, r, note = '', error = '', todo }) {
  const steps = Array.isArray(r.scenario) ? r.scenario : [];
  const asks = Array.isArray(r.scenario_questions) ? r.scenario_questions : [];
  const stepHtml = (s, i) => `<div class="step${s.kind === 'question' ? ' q' : ''}" data-step>
    <div class="top"><span class="n">${i + 1}</span>
      <input data-when value="${esc(s.when)}" placeholder="Moment (ex : À 20 minutes de la fin)">
      <select data-kind>${[['message', 'Message'], ['question', 'Question'], ['buttons', 'Boutons'], ['multi', 'Choix multiples'], ['followup', 'Relance LEMO'], ['note', 'Repère (italique)']].map(([v, l]) => `<option value="${v}"${(s.kind || 'message') === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
      <div class="tools"><button type="button" data-up title="Monter">↑</button><button type="button" data-down title="Descendre">↓</button><button type="button" data-del title="Supprimer">✕</button></div></div>
    <textarea data-text placeholder="Texte du message WhatsApp (pour une relance LEMO : la consigne, ex. creuser l’émotion)">${esc(s.text)}</textarea>
    <input data-options value="${esc((s.options || []).join(' | '))}" placeholder="Boutons : Oui | Non | Peut-être (20 caractères max chacun)" style="margin-top:8px${s.kind === 'buttons' || s.kind === 'multi' ? '' : ';display:none'}"></div>`;
  const preview = phonePreview(r);
  const body = `<style>${SCN_CSS}</style>
  <div class="head"><div><h1>Scénario · ${esc(r.org)}</h1>
    <p class="sub">${esc(r.first_name)} vit l’expérience de son public, guidé par l’assistant de la marque. Dans la démo, le temps est accéléré : chaque étape arrive dès sa réponse.</p></div>
    <div><span class="badge${r.scenario_ready && r.mode === 'scenario' ? ' on' : ''}">${r.mode !== 'scenario' ? 'Démo classique active' : r.scenario_ready ? 'En route' : 'Brouillon'}</span></div></div>
  ${error ? `<p class="ask" style="color:var(--red-ink)">${esc(error)}</p>` : ''}
  ${note ? `<p class="ok">${esc(note)}</p>` : ''}
  <div class="scn">
  <form class="card" method="post" action="/relances/${esc(r.id)}/scenario" id="scn">
    <input type="hidden" name="steps_json" id="steps_json"><input type="hidden" name="action" id="action" value="save">
    <div class="mode">
      <label><input type="radio" name="mode" value="classic"${r.mode !== 'scenario' ? ' checked' : ''}>Démo classique</label>
      <label><input type="radio" name="mode" value="scenario"${r.mode === 'scenario' ? ' checked' : ''}>Scénario sur mesure</label>
    </div>
    <div class="field"><label>Sa douleur</label><p class="${r.pain ? '' : 'note'}" style="font-size:14px">${r.pain ? esc(r.pain) : 'Pas encore renseignée.'} <a href="/relances/${esc(r.id)}">Modifier</a></p></div>
    <div class="field"><label for="persona">Qui parle</label><input id="persona" name="persona" value="${esc(r.persona || '')}" placeholder="l’assistant de la Plenitude Arena"></div>
    <div class="field"><label for="scenario_brief">Ce que l’IA doit savoir de l’expérience</label>
      <textarea id="scenario_brief" name="scenario_brief" rows="5" placeholder="Ex : Théo est un invité VIP en loge. C’est la marque partenaire qui lui a transmis le lien WhatsApp pour recevoir les dernières infos de la soirée. Quelques minutes avant le début : les dernières infos. À 20 minutes de la fin : comment se passe la soirée. Le lendemain : ce qu’il en retient.">${esc(r.scenario_brief || '')}</textarea>
      <p class="help">Faits, déroulé, ton. L’IA n’invente aucun fait précis : ce qui manque, elle vous le demande.</p></div>
    ${asks.length ? `<div class="ask"><b>L’IA vous demande</b><ul>${asks.map((q) => `<li>${esc(q)}</li>`).join('')}</ul><p class="note">Répondez dans le champ ci-dessus, puis redemandez à l’IA.</p></div>` : ''}
    <h2 style="margin-top:22px">Les étapes</h2>
    <div id="steps">${steps.map(stepHtml).join('')}</div>
    <button class="ghost" type="button" id="add" style="margin-top:10px">${icon('plus', 16)} Ajouter une étape</button>
    <div class="field"><label for="instruction">Demander à l’IA</label>
      <textarea id="instruction" name="instruction" rows="2" placeholder="${steps.length ? 'Ex : plus court ; ajoute une étape à la mi-temps ; question du lendemain plus concrète…' : 'Facultatif : une consigne pour la première version.'}"></textarea></div>
    <div class="scn-bar">
      <button class="wa" type="submit" data-action="ai">${steps.length ? 'Demander à l’IA' : 'Proposer un scénario'}</button>
      <button class="ghost" type="submit" data-action="save">Enregistrer</button>
      ${r.scenario_ready ? '<button class="ghost" type="submit" data-action="draft">Repasser en brouillon</button>' : '<button class="ghost" type="submit" data-action="ready">Valider : c’est en route</button>'}
      <a class="ghost" href="/relances">Retour</a>
    </div>
    <p class="note">Validé et en mode « Scénario sur mesure », le lien /r/${esc(r.code)} lance ce scénario. Sinon, c’est la démo classique.</p>
  </form>
  <aside class="wa-ph"><div class="hd">${esc(r.persona || 'Assistant')} · aperçu</div><div class="bd">${preview}</div></aside>
  </div>`;
  const script = `(function(){
  var box=document.getElementById('steps'),form=document.getElementById('scn');
  var tpl=${JSON.stringify(stepHtml({ when: '', kind: 'message', text: '' }, 0)).replace(/</g, '\\u003c')};
  function renum(){box.querySelectorAll('[data-step]').forEach(function(s,i){var k=s.querySelector('[data-kind]').value;s.querySelector('.n').textContent=i+1;s.classList.toggle('q',k!=='message');s.querySelector('[data-options]').style.display=(k==='buttons'||k==='multi')?'':'none'})}
  box.addEventListener('click',function(e){var s=e.target.closest('[data-step]');if(!s)return;
    if(e.target.hasAttribute('data-del'))s.remove();
    if(e.target.hasAttribute('data-up')&&s.previousElementSibling)box.insertBefore(s,s.previousElementSibling);
    if(e.target.hasAttribute('data-down')&&s.nextElementSibling)box.insertBefore(s.nextElementSibling,s);renum()});
  box.addEventListener('change',renum);
  document.getElementById('add').addEventListener('click',function(){var d=document.createElement('div');d.innerHTML=tpl;box.appendChild(d.firstChild);renum()});
  form.querySelectorAll('[data-action]').forEach(function(b){b.addEventListener('click',function(){document.getElementById('action').value=b.getAttribute('data-action');if(b.getAttribute('data-action')==='ai'){b.textContent='L’IA rédige…'}})});
  form.addEventListener('submit',function(){var st=[].map.call(box.querySelectorAll('[data-step]'),function(s){return{when:s.querySelector('[data-when]').value,kind:s.querySelector('[data-kind]').value,text:s.querySelector('[data-text]').value,options:s.querySelector('[data-options]').value.split('|').map(function(x){return x.trim()}).filter(Boolean)}});document.getElementById('steps_json').value=JSON.stringify(st)});
})();`;
  return shell({ company, active: 'relances', todo, title: 'Scénario', body, script });
}


// ---------- Atelier : construire la démo en conversation avec l'IA ----------
export function atelierView({ company, r, todo, error = '', base, invite }) {
  const chat = Array.isArray(r.chat) ? r.chat : [];
  const link = `${base}/r/${r.code}`;
  const ready = !r.draft && r.scenario_ready;
  const send = r.phone ? `https://wa.me/${r.phone}?text=${encodeURIComponent(invite(r))}` : null;
  const fiche = [['Organisation', r.org === 'Nouvelle démo' ? '' : r.org], ['Prospect', [r.first_name, r.role].filter(Boolean).join(' · ')], ['Numéro', r.phone], ['Son public', r.audience], ['Sa douleur', r.pain], ['Qui parle', r.persona]];
  const body = `<style>${SCN_CSS}
.chat{display:flex;flex-direction:column;gap:10px;max-height:56vh;overflow:auto;padding:4px 2px 8px}
.msg{max-width:88%;border-radius:14px;padding:10px 13px;font-size:15px;line-height:1.45;white-space:pre-wrap}
.msg.ai{background:#F1F2F6;align-self:flex-start}.msg.me{background:#1A1A1A;color:#fff;align-self:flex-end}
.composer{display:grid;gap:8px;margin-top:12px}.composer textarea{min-height:90px;font-size:16px}
.fiche{display:grid;grid-template-columns:110px 1fr;gap:6px 10px;font-size:13.5px;margin-top:10px}.fiche span{color:var(--mute)}.fiche .empty-v{color:#C07A5B}
.done{background:#F2FBF5;border:1px solid #BFE6CB;border-radius:14px;padding:16px;margin-top:16px}.done code{word-break:break-all}
details.pv summary{cursor:pointer;font-weight:500;margin:16px 0 8px}
@media (min-width:901px){details.pv summary{display:none}}</style>
  <div class="head"><div><h1>Atelier · ${esc(r.org)}</h1><p class="sub">Dictez, corrigez, demandez : l’IA construit le parcours et vous pose ses questions.</p></div>
    <span class="badge${ready ? ' on' : ''}">${ready ? 'En route' : 'Brouillon'}</span></div>
  ${error ? `<p class="ask" style="color:var(--red-ink)">${esc(error)}</p>` : ''}
  ${ready ? `<div class="done"><strong>La démo est prête.</strong> Le lien lance ce parcours.<p style="margin-top:6px"><code>${esc(link)}</code></p>
    <div class="scn-bar">${send ? `<a class="wa" href="${esc(send)}" target="_blank" rel="noopener">${icon('chat', 16)} Envoyer à ${esc(r.first_name)}</a>` : ''}<a class="ghost" href="${esc(link)}" target="_blank" rel="noopener">Tester sur mon téléphone</a><button class="ghost" type="button" data-copy="${esc(link)}">Copier le lien</button></div>
    ${send ? '' : '<p class="note">Donnez son numéro à l’IA pour l’envoyer en une touche.</p>'}</div>` : ''}
  <div class="scn">
    <div>
      <div class="card">
        <div class="chat" id="chat">${chat.map((m) => `<div class="msg ${m.role === 'me' ? 'me' : 'ai'}">${esc(m.text)}</div>`).join('')}</div>
        <form class="composer" method="post" action="/relances/${esc(r.id)}/atelier" id="composer">
          <textarea name="message" id="message" placeholder="Ex : Rendez-vous avec Julie, directrice expérience client de l’aéroport de Bordeaux. Sa douleur : les passagers en retard… Je veux : un accueil, deux boutons, puis une relance sur l’émotion…" required></textarea>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><button class="wa" type="submit" id="go">Envoyer à l’IA</button><span class="note" style="margin:0">Astuce : le micro du clavier permet de dicter.</span></div>
        </form>
      </div>
      <div class="card" style="margin-top:16px"><h2>La fiche</h2>
        <div class="fiche">${fiche.map(([k, v]) => `<span>${k}</span><div${v ? '' : ' class="empty-v"'}>${v ? esc(v) : 'à préciser'}</div>`).join('')}</div>
        <div class="scn-bar">
          <form method="post" action="/relances/${esc(r.id)}/atelier/valider" style="display:inline"><button class="wa" type="submit">${ready ? 'Mettre à jour le lien' : 'Valider : obtenir le lien'}</button></form>
          <a class="ghost" href="/relances/${esc(r.id)}/scenario">Modifier les étapes à la main</a>
          <a class="ghost" href="/relances">Retour</a>
        </div>
      </div>
    </div>
    <details class="pv" open><summary>Voir le parcours (${(r.scenario || []).length} étapes)</summary>
      <aside class="wa-ph"><div class="hd">${esc(r.persona || 'Assistant')} · aperçu</div><div class="bd">${phonePreview(r)}</div></aside>
    </details>
  </div>`;
  const script = `(function(){
  var c=document.getElementById('chat');if(c)c.scrollTop=c.scrollHeight;
  var f=document.getElementById('composer'),t=document.getElementById('message');
  if(window.matchMedia('(max-width:900px)').matches){var d=document.querySelector('details.pv');if(d)d.open=false}
  t.addEventListener('keydown',function(e){if(e.key==='Enter'&&(e.metaKey||e.ctrlKey)){f.requestSubmit()}});
  f.addEventListener('submit',function(){var m=document.createElement('div');m.className='msg me';m.textContent=t.value;c.appendChild(m);var w=document.createElement('div');w.className='msg ai';w.textContent='L’IA construit la démo…';c.appendChild(w);c.scrollTop=c.scrollHeight;var b=document.getElementById('go');b.disabled=true;b.textContent='Patientez…'});
  document.querySelectorAll('[data-copy]').forEach(function(b){b.addEventListener('click',function(){var u=b.getAttribute('data-copy');(navigator.clipboard?navigator.clipboard.writeText(u):Promise.reject()).then(function(){b.textContent='Lien copié'},function(){prompt('Lien',u)})})});
})();`;
  return shell({ company, active: 'relances', todo, title: 'Atelier', body, script });
}

// ---------- Cartes lisibles (Prospection et Relances) ----------
const CARD_CSS = `<style>
.intro{display:flex;gap:14px;align-items:flex-start;margin-top:18px;padding:14px 16px;border-radius:14px;background:#FFF8E6;border:1px solid #F3DFA6;font-size:14px;line-height:1.5}
.intro b{font-weight:600}
.linkbox{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:12px;padding:12px 14px;border:1px solid var(--line);border-radius:12px;background:#fff}
.linkbox code{font-size:14px;word-break:break-all;flex:1;min-width:200px}
.tabs2{display:flex;gap:6px;flex-wrap:wrap;margin:22px 0 14px}
.tabs2 a{border:1px solid var(--line);border-radius:99px;padding:6px 13px;font-size:13px;color:#333;text-decoration:none;background:#fff}
.tabs2 a.on{background:#1A1A1A;color:#fff;border-color:#1A1A1A}
.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:14px;align-items:start}
.pc{border:1px solid var(--line);border-radius:16px;background:#fff;padding:16px;display:flex;flex-direction:column;gap:12px}
.pc header{display:flex;gap:12px;align-items:center}
.pc header .who{flex:1;min-width:0}.pc .name{font-weight:600;font-size:16px}.pc .meta{color:var(--mute);font-size:12.5px;margin-top:2px}
.pc .lbl{font-size:11px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--mute);margin-bottom:4px}
.pc .q{font-size:14.5px;line-height:1.5;color:#222;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden;cursor:pointer}
.pc .q.full{-webkit-line-clamp:unset}
.pc .lemo{background:#F7F8FF;border-radius:12px;padding:10px 12px;font-size:13.5px;line-height:1.5}
.pc .lemo div+div{margin-top:3px}
.pc .empty-c{color:var(--mute);font-size:14px}
.pc footer{display:flex;gap:8px;flex-wrap:wrap;margin-top:auto;padding-top:4px}
.pc details summary{cursor:pointer;font-size:13px;color:#555}
.pc details>div{margin-top:8px;font-size:13.5px;line-height:1.5}
.pc .small{font-size:13px;padding:8px 12px}
@media (max-width:700px){.cards{grid-template-columns:1fr}}
</style>`;
const CARD_SCRIPT = `(function(){
  document.querySelectorAll('.pc .q').forEach(function(q){q.addEventListener('click',function(){q.classList.toggle('full')})});
  document.querySelectorAll('[data-contacted]').forEach(function(a){a.addEventListener('click',function(){fetch('/early-adopters/'+a.getAttribute('data-contacted')+'/contacted',{method:'POST'})})});
  document.querySelectorAll('[data-copy]').forEach(function(b){b.addEventListener('click',function(){var u=b.getAttribute('data-copy');(navigator.clipboard?navigator.clipboard.writeText(u):Promise.reject()).then(function(){b.textContent='Lien copié'},function(){prompt('Lien',u)})})});
})();`;
const lemoLines = (r) => (r?.lemo_lines || []).filter((l) => !/^d[ée]tail/i.test(l.label)).slice(0, 3);
const lemoBlock = (r) => {
  const lines = lemoLines(r);
  return lines.length ? `<div class="lemo"><div class="lbl">Vu par LEMO</div>${lines.map((l) => `<div><strong>${esc(l.label)} :</strong> ${esc(l.text)}</div>`).join('')}</div>` : '';
};
const quoteBlock = (label, text) => (text ? `<div><div class="lbl">${esc(label)}</div><p class="q">${esc(text)}</p></div>` : '');

function prospectCard(m) {
  const r = m.report || {};
  const [dot, label] = status(m);
  const wa = m.phone && !m.opted_out_at ? `https://wa.me/${m.phone}?text=${encodeURIComponent(defaultMessage(m))}` : null;
  const source = m.inviter ? `invité par ${esc(m.inviter)}` : 'lien d’invitation';
  const camp = (m.campaigns || [])[0];
  const done = camp ? camp.responses.filter((x) => x.state === 'done') : [];
  return `<article class="pc">
  <header><div class="avatar">${esc(initials(m.first_name))}</div><div class="who"><div class="name">${esc(m.first_name || 'Sans prénom')}</div><div class="meta">${esc(ago(m.updated_at))} · ${source}</div></div>
    <span class="pill"><span class="dot ${dot}"></span>${esc(label)}</span></header>
  ${m.opted_out_at ? '<p class="empty-c">A écrit STOP : réponses supprimées.</p>' : m.experience ? `${quoteBlock('Son moment', m.experience)}${quoteBlock('Sa réponse à la relance', m.blindspot)}${lemoBlock(r)}` : '<p class="empty-c">Pas encore de récit.</p>'}
  ${camp ? `<details><summary>Sa campagne « ${esc(camp.title)} » : ${done.length} retour${done.length > 1 ? 's' : ''}</summary><div>${done.map((x, i) => `<p style="margin-top:6px"><strong>Retour ${i + 1}</strong><br>${lemoLines(x.analysis).map((l) => `${esc(l.label)} : ${esc(l.text)}`).join('<br>')}</p>`).join('') || 'Aucun retour pour l’instant.'}</div></details>` : ''}
  ${wa ? `<footer><a class="wa small" href="${esc(wa)}" target="_blank" rel="noopener" data-contacted="${esc(m.id)}">${icon('chat', 16)} Écrire sur WhatsApp</a></footer>` : ''}
</article>`;
}

// Prospection : une ligne par personne, du plus récent au plus ancien, pastille de statut bien visible.
// Clic sur une ligne : l'état des lieux s'affiche à droite (sur téléphone, il se déplie sous la ligne).
const PILL = { todo: ['À contacter', '#FDEBD8', '#A4480B'], wip: ['En cours', '#FFF3C4', '#7A5D00'], done: ['Contacté', '#DDF4E4', '#1E7A3C'], stop: ['STOP', '#EEEEF0', '#666'] };
const prospectState = (m) => (m.opted_out_at ? 'stop' : m.contacted_at ? 'done' : m.report ? 'todo' : 'wip');
const pill = (k, n = null) => `<span class="sp" style="background:${PILL[k][1]};color:${PILL[k][2]}"><i style="background:${PILL[k][2]}"></i>${PILL[k][0]}${n === null ? '' : ` · ${n}`}</span>`;
const LIST_CSS = `<style>
.pl{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:18px;align-items:start;margin-top:14px}
.rows{border:1px solid var(--line);border-radius:14px;background:#fff;overflow:hidden}
.pr{display:grid;grid-template-columns:minmax(0,1fr) auto 64px;gap:12px;align-items:center;padding:13px 16px;border-bottom:1px solid var(--line);cursor:pointer}
.pr:last-of-type{border-bottom:0}.pr:hover{background:#FAFAFB}.pr.sel{background:#F4F5FF}
.pr .nm{font-weight:600;font-size:15px;overflow-wrap:anywhere}.pr .sn{display:none}.pr .src{color:var(--mute);font-size:12px;margin-top:2px}
.pr .sn{color:#444;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.pr .dt{color:var(--mute);font-size:12.5px;text-align:right;white-space:nowrap}
.sp{display:inline-flex;align-items:center;gap:6px;border-radius:99px;padding:4px 10px;font-size:12.5px;font-weight:600;white-space:nowrap}.sp i{width:7px;height:7px;border-radius:50%}
.kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-top:12px}
.kpis div{border:1px solid var(--line);border-radius:12px;background:#fff;padding:12px 14px}.kpis b{display:block;font-size:22px;font-weight:600}.kpis span{display:block;font-size:13px;color:#444}.kpis em{display:block;font-style:normal;font-size:12px;color:var(--mute);margin-top:2px}
@media (max-width:700px){.kpis{grid-template-columns:repeat(2,minmax(0,1fr))}}
.flt{display:flex;gap:8px;flex-wrap:wrap;margin-top:20px}.flt a{text-decoration:none;border-radius:99px;outline:2px solid transparent}.flt a.on{outline-color:#1A1A1A}
.flt .all{display:inline-flex;align-items:center;border-radius:99px;padding:4px 12px;font-size:12.5px;font-weight:600;background:#1A1A1A;color:#fff}
.det{display:none}
.panel{position:sticky;top:16px;border:1px solid var(--line);border-radius:14px;background:#fff;padding:18px;max-height:calc(100vh - 40px);overflow:auto}
.panel .hd{display:flex;justify-content:space-between;gap:10px;align-items:center}.panel .hd b{font-size:17px}
.panel .lbl,.pr .det .lbl{font-size:11px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--mute);margin:16px 0 5px}
.panel p,.pr .det p{font-size:14.5px;line-height:1.5;color:#222}
.panel .lemo,.pr .det .lemo{background:#F7F8FF;border-radius:12px;padding:10px 12px;font-size:13.5px;line-height:1.5;margin-top:14px}
.panel .act,.pr .det .act{margin-top:16px;display:flex;gap:8px;flex-wrap:wrap}
@media (max-width:900px){.pl{grid-template-columns:1fr}.panel{display:none}
  .pr{grid-template-columns:minmax(0,1fr) auto;gap:6px 10px}.pr .sn{display:block;grid-column:1/-1;white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}.pr .dt{grid-row:1;grid-column:2;text-align:right}.pr .st{grid-column:1}
  .pr.sel .det{display:block;grid-column:1/-1;padding-top:4px}.pr.sel .det .hd,.pr.sel .det>.src{display:none}.pr.sel .sn{-webkit-line-clamp:unset;display:none}}
</style>`;
// Nom WhatsApp affiché seulement s'il apporte quelque chose (différent du prénom saisi).
const waName = (m) => m.wa_name && m.wa_name.trim().toLowerCase() !== String(m.first_name || '').trim().toLowerCase();
function prospectRow(m) {
  const r = m.report || {};
  const k = prospectState(m);
  const lines = lemoLines(r);
  const wa = m.phone && !m.opted_out_at ? `https://wa.me/${m.phone}?text=${encodeURIComponent(defaultMessage(m))}` : null;
  const source = m.inviter ? `invité par ${esc(m.inviter)}` : 'lien d’invitation';
  const camp = (m.campaigns || [])[0];
  const done = camp ? camp.responses.filter((x) => x.state === 'done') : [];
  const snippet = m.opted_out_at ? 'A écrit STOP' : m.wants_contact_at && !m.contacted_at ? 'Demande à être recontacté' : stoppedAt(m) && !m.experience ? stoppedAt(m) : m.experience || 'Démo en cours, pas encore de récit';
  const detail = `<div class="hd"><b>${esc(m.first_name || 'Sans prénom')}</b>${pill(k)}</div>
    ${waName(m) ? `<div style="font-size:14px;margin-top:2px">WhatsApp : <strong>${esc(m.wa_name)}</strong></div>` : ''}
    <div class="src" style="color:var(--mute);font-size:12.5px;margin-top:4px">${esc(ago(m.updated_at))} · ${source}${m.phone ? ` · ${esc(phoneFmt(m.phone))}` : ''}</div>
    <form class="note-f" data-note="${esc(m.id)}" style="margin-top:14px;background:#F6F6F8;border-radius:12px;padding:10px 12px">
      <div class="lbl" style="margin:0 0 6px">Infos ajoutées par Florio${m.founder_note_at ? ` · ${esc(ago(m.founder_note_at))}` : ''}</div>
      <textarea name="note" rows="3" placeholder="Qui vous l’a envoyé, son entreprise, son environnement, pourquoi c’est intéressant…" style="width:100%;border:1px solid var(--line);border-radius:10px;padding:8px 10px;font:inherit;font-size:14px;background:#fff;resize:vertical">${esc(m.founder_note || '')}</textarea>
      <div style="display:flex;gap:8px;align-items:center;margin-top:6px"><button class="ghost small" type="submit">Enregistrer</button><span class="note-ok" style="font-size:12.5px;color:var(--mute)"></span></div>
    </form>
    ${m.opted_out_at ? '<p style="margin-top:14px">A écrit STOP : réponses supprimées, ne plus contacter.</p>' : ''}
    ${m.wants_contact_at && !m.opted_out_at ? `<p style="margin-top:14px;background:#FDEBD8;color:#A4480B;border-radius:10px;padding:8px 12px;font-weight:600">Demande à être recontacté (${esc(ago(m.wants_contact_at))})</p>` : ''}
    ${stoppedAt(m) ? `<p style="margin-top:14px;background:#FFF3C4;color:#7A5D00;border-radius:10px;padding:8px 12px;font-weight:600">Démo pas terminée · ${esc(stoppedAt(m))} (${esc(ago(m.updated_at))})</p>` : ''}
    ${m.experience ? `<div class="lbl">Son moment</div><p>${esc(m.experience)}</p>` : ''}
    ${stoppedAt(m) && m.followup ? `<div class="lbl">Dernière question reçue</div><p>${esc(m.followup)}</p>` : ''}
    ${m.blindspot ? `<div class="lbl">${esc(m.followup || 'Relance')}</div><p>${esc(m.blindspot)}</p>` : ''}
    ${lines.length ? `<div class="lemo"><div class="lbl" style="margin-top:0">Vu par LEMO</div>${lines.map((l) => `<div><strong>${esc(l.label)} :</strong> ${esc(l.text)}</div>`).join('')}</div>` : ''}
    ${camp ? `<div class="lbl">Sa campagne · ${esc(camp.title)} · ${done.length} retour${done.length > 1 ? 's' : ''}</div><p>« ${esc(camp.question)} »</p>${done.map((x, i) => `<p style="margin-top:6px;font-size:13.5px"><strong>Retour ${i + 1} :</strong> ${lemoLines(x.analysis).map((l) => `${esc(l.label)} : ${esc(l.text)}`).join(' · ')}</p>`).join('')}` : ''}
    ${wa ? `<div class="act"><a class="wa" href="${esc(wa)}" target="_blank" rel="noopener" data-contacted="${esc(m.id)}">${icon('chat', 16)} Écrire sur WhatsApp</a></div>` : ''}`;
  return `<div class="pr" data-row>
    <div><div class="nm">${esc(m.first_name || 'Sans prénom')}${waName(m) ? ` <span style="font-weight:400;color:var(--mute)">· ${esc(m.wa_name)}</span>` : ''}</div><div class="src">${source}${m.founder_note ? ' · note de Florio' : ''}</div></div>
    <div class="st">${pill(k)}</div>
    <div class="sn">${esc(snippet)}</div>
    <div class="dt">${esc(ago(m.updated_at))}</div>
    <div class="det">${detail}</div>
  </div>`;
}
const LIST_SCRIPT = `(function(){
  var panel=document.getElementById('panel'),rows=[].slice.call(document.querySelectorAll('[data-row]'));
  function pick(r){rows.forEach(function(x){x.classList.toggle('sel',x===r&&!(window.innerWidth<=900&&x.classList.contains('sel')&&x===r&&x._open))});
    if(window.innerWidth<=900){r._open=!r._open;r.classList.toggle('sel',r._open);return}
    panel.innerHTML=r.querySelector('.det').innerHTML;bind(panel)}
  function bind(root){root.querySelectorAll('[data-contacted]').forEach(function(a){a.addEventListener('click',function(e){e.stopPropagation();fetch('/early-adopters/'+a.getAttribute('data-contacted')+'/contacted',{method:'POST'})})})}
  rows.forEach(function(r){r.addEventListener('click',function(e){if(e.target.closest('a,form'))return;pick(r)})});
  // Infos ajoutées par Florio : enregistrées sans recharger la page (fiche de la liste et panneau à jour).
  document.addEventListener('submit',function(e){var f=e.target.closest('form[data-note]');if(!f)return;e.preventDefault();
    var id=f.getAttribute('data-note'),v=f.querySelector('textarea').value,ok=f.querySelector('.note-ok');ok.textContent='Enregistrement…';
    fetch('/early-adopters/'+id+'/note',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'note='+encodeURIComponent(v)}).then(function(r){
      if(!r.ok)throw 0;ok.textContent='Enregistré';
      document.querySelectorAll('form[data-note="'+id+'"] textarea').forEach(function(t){t.value=v;t.textContent=v});
    }).catch(function(){ok.textContent='Échec, réessayez'})});
  bind(document);
  if(rows[0]&&window.innerWidth>900)pick(rows[0]);
  document.querySelectorAll('[data-copy]').forEach(function(b){b.addEventListener('click',function(){var u=b.getAttribute('data-copy');(navigator.clipboard?navigator.clipboard.writeText(u):Promise.reject()).then(function(){b.textContent='Lien copié'},function(){prompt('Lien',u)})})});
})();`;

export function prospectionView({ company, members, counts, filter, sources = [], todo = 0 }) {
  const f = (k, html) => `<a class="${filter === k ? 'on' : ''}" href="/prospection?f=${k}">${html}</a>`;
  const body = `${CARD_CSS}${LIST_CSS}
  <div class="head"><div><h1>Prospection</h1><p class="sub">Les personnes arrivées par votre lien d’invitation, de la plus récente à la plus ancienne.</p></div></div>
  <div class="intro"><div><b>Des inconnus.</b> Vous n’avez jamais eu de contact avec ces personnes. Un mentor ou un contact transfère votre lien d’invitation à qui il veut : vous découvrez leur prénom et ce qu’elles racontent quand elles écrivent à LEMO.</div></div>
  ${sources.map(({ label, url, stats }) => `<div style="margin-top:18px"><div class="lbl" style="font-size:11px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--mute)">Lien utilisé par ${esc(label)}</div>
  <div class="linkbox" style="margin-top:6px"><code>${esc(url)}</code><button class="wa small" type="button" data-copy="${esc(url)}">${icon('link', 16)} Copier</button></div>
  ${stats ? `<div class="kpis"><div><b>${stats.views}</b><span>visites de la page</span><em>dont ${stats.mobile} sur téléphone</em></div><div><b>${stats.continues}</b><span>ont saisi leur prénom</span></div><div><b>${stats.starts}</b><span>arrivés sur WhatsApp</span></div><div><b>${stats.done}</b><span>démos terminées</span></div></div>` : ''}</div>`).join('')}
  <p class="note" style="margin-top:6px">7 derniers jours. Les robots d’aperçu (LinkedIn, WhatsApp) sont exclus ; certains outils de sécurité d’entreprise peuvent être comptés comme des visites.</p>
  <nav class="flt">${f('all', `<span class="all">Tous · ${counts.all || 0}</span>`)}${f('todo', pill('todo', counts.todo || 0))}${f('wip', pill('wip', counts.wip || 0))}${f('done', pill('done', counts.done || 0))}</nav>
  <div class="pl">
    <section class="rows">${members.length ? members.map(prospectRow).join('') : '<div class="empty" style="padding:20px">Personne ici pour l’instant.</div>'}</section>
    <aside class="panel" id="panel"><p style="color:var(--mute)">Choisissez une personne pour voir son état des lieux.</p></aside>
  </div>`;
  return shell({ company, active: 'prospection', todo, title: 'Prospection', body, script: LIST_SCRIPT });
}

function relanceCard(r, base, invite) {
  const [dot, label] = relanceStatus(r);
  const link = `${base}/r/${r.code}`;
  const send = r.phone ? `https://wa.me/${r.phone}?text=${encodeURIComponent(invite(r))}` : null;
  const scn = r.mode === 'scenario';
  const rep = r.report || {};
  const answers = Array.isArray(r.scenario_answers) ? r.scenario_answers : [];
  const collected = answers.length
    ? answers.map((a) => quoteBlock(a.when || 'Sa réponse', a.answer)).join('')
    : `${quoteBlock('Son moment', r.experience)}${quoteBlock('Sa réponse à la relance', r.blindspot && !rep.feedback ? r.blindspot : null)}`;
  const edit = r.draft || scn ? `/relances/${r.id}/atelier` : `/relances/${r.id}`;
  return `<article class="pc">
  <header><div class="avatar">${esc(initials(r.org))}</div><div class="who"><div class="name">${esc(r.org)}</div><div class="meta">${esc([r.first_name, r.role].filter(Boolean).join(' · ') || 'Contact à préciser')}${r.draft ? '' : ` · ${r.views || 0} visite${r.views > 1 ? 's' : ''}, ${r.starts || 0} sur WhatsApp`}${r.member_id ? ` · démo faite par ${esc(r.member_name || 'inconnu')}${r.member_phone ? ` (${esc(phoneFmt(r.member_phone))})` : ''}` : ''}</div></div>
    <span class="pill"><span class="dot ${dot}"></span>${esc(label)}</span></header>
  ${r.member_id && (answers.length || r.experience) ? `${collected}${lemoBlock(rep)}${rep.feedback ? quoteBlock('Son avis sur la démo', rep.feedback) : ''}` : `<p class="empty-c">${r.draft ? 'Démo en préparation avec l’IA.' : r.pain ? esc(r.pain) : 'Rien de reçu pour l’instant.'}</p>`}
  <details><summary>Voir le message d’envoi et le parcours</summary><div>
    <p class="q full" style="cursor:auto">${esc(invite(r))}</p>
    ${scn ? stepsList(r.scenario) : `<p style="margin-top:8px"><strong>Sa question :</strong> ${esc(r.moment_question)}</p>`}
  </div></details>
  <footer>
    ${r.draft ? `<a class="wa small" href="/relances/${esc(r.id)}/atelier">${icon('chat', 16)} Continuer avec l’IA</a>`
      : send ? `<a class="wa small" href="${esc(send)}" target="_blank" rel="noopener">${icon('chat', 16)} Envoyer le lien</a>`
      : `<button class="wa small" type="button" data-copy="${esc(link)}">${icon('link', 16)} Copier le lien</button>`}
    <a class="ghost small" href="${esc(edit)}">Modifier</a>
    ${r.draft ? '' : `<a class="ghost small" href="${esc(link)}?demo=1" target="_blank" rel="noopener">Aperçu</a>`}
  </footer>
</article>`;
}

// ---------- Relance guidée : formulaire ----------
export function guidedFormView({ company, r = {}, error = '', note = '', todo, base }) {
  const f = (name, label, help, area = true, rows = 3) => `<div class="field"><label for="g_${name}">${label}</label>
    ${area ? `<textarea id="g_${name}" name="${name}" rows="${rows}">${esc(r[name] || '')}</textarea>` : `<input id="g_${name}" name="${name}" value="${esc(r[name] || '')}">`}
    ${help ? `<p class="help">${help}</p>` : ''}</div>`;
  const action = r.id ? `/relances/${esc(r.id)}/guided` : '/relances/guided';
  const link = r.code ? `${base}/r/${r.code}` : '';
  const body = `${CARD_CSS}<style>.field textarea{width:100%;border:1px solid var(--line);border-radius:10px;padding:11px 12px;font:inherit;font-size:15px;background:#fff;resize:vertical}.gsep{font-size:11px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--mute);margin:22px 0 4px}</style>
  <div class="head"><div><h1>${r.id ? esc(r.org) : 'Nouveau test personnalisé'}</h1><p class="sub">Même parcours que la Prospection, dans le thème du compte. La personne saisit son prénom, vit la démo, puis reçoit « voilà aussi ce qu’on peut faire » : fin du test.</p></div></div>
  ${link ? `<div class="linkbox"><code>${esc(link)}</code><button class="wa small" type="button" data-copy="${esc(link)}">${icon('link', 16)} Copier le lien</button><a class="ghost small" href="${esc(link)}?demo=1" target="_blank" rel="noopener">Aperçu</a></div>` : ''}
  <form class="card form" method="post" action="${action}" style="margin-top:16px;max-width:720px">
    ${note ? `<p class="saved">${esc(note)}</p>` : ''}${error ? `<p class="saved" style="background:#FDEBD8;color:#A4480B">${esc(error)}</p>` : ''}
    ${f('org', 'Entreprise', '', false)}
    ${f('first_name', 'Contact (facultatif)', 'Pour vous repérer dans la liste. La personne saisit elle-même son prénom sur la page.', false)}
    ${f('pain', 'Contexte : qui on veut intégrer, et pourquoi', 'Ex. ATMB veut informer les usagers de leur tronçon en temps réel sur WhatsApp, et savoir si l’info trafic arrive au bon moment.', true, 4)}
    <div><button class="wa" type="submit" name="action" value="fill">${icon('chat', 16)} Préparer le parcours avec l’IA</button></div>
    <div class="gsep">Le parcours</div>
    ${f('moment_question', '1. Question d’ouverture', 'Place la personne dans le rôle du public, puis une question large. Suivie automatiquement de la mention confidentialité / STOP.')}
    ${f('objective', '2. Ce que l’entreprise veut apprendre', 'Sert à juger si la dernière question est utile, et à orienter l’angle mort de la synthèse.', true, 2)}
    ${f('last_question', '3. Dernière question (si le premier récit ne suffit pas)', 'Fixe, courte, elle fait apparaître l’enjeu business. Modèle restaurant : « Avez-vous commandé tout ce qui vous faisait envie ce jour-là ? »', false)}
    ${f('example_story', '4. Situation type (si les réponses sont trop courtes)', 'Racontée à la première personne : un moment agréable, un irritant, une conséquence.')}
    ${f('quick_answer', '5. Réponse rapide (bouton pour les pressés)', 'Réponse type de 7 à 8 lignes, envoyée quand la personne touche « Réponse rapide » : la synthèse suit directement, sans relance. Vide = pas de bouton.', true, 6)}
    ${f('outro', '6. « Voilà aussi ce qu’on peut faire »', 'Envoyé après la synthèse : c’est la fin du test.', true, 5)}
    <div class="gsep">Retours produits (testeurs)</div>
    <div class="field"><label style="display:flex;gap:8px;align-items:center;font-weight:600"><input type="checkbox" name="feedback_mode" ${r.feedback_mode ? 'checked' : ''} style="width:auto"> Mode retours produits : après chaque retour, la liste des produits</label><p class="help">Le message d’arrivée (texte d’engagement) part tel quel, puis « Bien reçu ! » (le champ Message ci-dessous, s’il est rempli). Chaque retour reçoit la liste, avec comme texte le champ 6 (« Voilà aussi… ») s’il est rempli ; le produit choisi range le retour, sans autre message.</p></div>
    <div class="field"><label for="g_products">Produits (un par ligne, 10 au plus : nom court | description)</label><textarea id="g_products" name="products" rows="6" placeholder="Xplore Core SS28 | Bâtons Xplore Core&#10;ou, en deux étapes : Bâtons : Bâton Alpi Carbon">${esc((Array.isArray(r.products) ? r.products : []).map((p) => `${p.family ? `${p.family} : ` : ''}${p.title}${p.description ? ` | ${p.description}` : ''}`).join('\n'))}</textarea><p class="help">Nom court : 24 caractères maximum (limite WhatsApp). Avec « Famille : produit » sur chaque ligne, la personne choisit d’abord la famille, puis le produit (au-delà de 10 produits, une ligne « Autres… » ouvre la suite).</p></div>
    ${f('list_button', 'Texte du bouton de la liste (20 caractères maximum)', 'Vide : « Choisir le produit ».', false)}
    ${f('choice_ack', 'Message après le choix du produit (facultatif)', 'Vide : rien n’est envoyé après le choix. « {produit} » est remplacé par le produit choisi.', true, 3)}
    ${f('flow_id', 'Formulaire WhatsApp (Flow) : identifiant Meta (facultatif)', 'Rempli : le produit se choisit dans un formulaire, un seul écran avec menu déroulant (écran PRODUIT, champ « produit », ids des produits ci-dessus). Vide : famille puis produit en listes.', false)}
    ${f('feedback_wait_s', 'Attente avant la liste (secondes de silence)', '0 = la liste part après chaque message. Ex. 60 : les messages envoyés à la suite forment un seul retour. Sans choix sous 10 minutes, le retour est enregistré « À classer ».', false)}
    ${f('wa_message', 'Message d’arrivée (texte d’engagement)', 'Ex. « Je teste les produits Simond lors du séminaire interne et valide mon engagement… ». Vide = message standard avec le prénom.', true, 3)}
    <div class="gsep">Bouton côté client (facultatif)</div>
    <div class="field"><label style="display:flex;gap:8px;align-items:center;font-weight:600"><input type="checkbox" name="review_mode" ${r.review_mode ? 'checked' : ''} style="width:auto"> Mode avis Google : deux portes dès l’arrivée</label><p class="help">Noter en 1 clic (le bouton ci-dessous), ou dicter son avis en vocal : LEMO le met au propre, un bouton le copie et ouvre Google. La question d’ouverture sert alors de mise en situation.</p></div>
    <p class="help" style="margin-top:0">Envoyé à toutes les personnes juste après leur réponse, avant la synthèse. Ex. un avis Google : le lien « demander des avis » de la fiche Google du magasin.</p>
    ${f('cta_text', 'Message', 'Ex. « Merci ! Votre expérience peut aider d’autres sportifs : partagez-la sur Google, cela prend 30 secondes. »', true, 3)}
    ${f('cta_label', 'Texte du bouton (20 caractères maximum)', 'Ex. « Laisser un avis »', false)}
    ${f('cta_url', 'Lien du bouton', 'Lien commençant par https://. Pour une démo : ' + esc(base) + '/avis-demo', false)}
    <div class="field"><label style="display:flex;gap:8px;align-items:center;font-weight:400"><input type="checkbox" name="cta_echo" ${r.cta_echo ? 'checked' : ''} style="width:auto"> Renvoyer à la personne son propre message, prêt à copier-coller</label></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="wa" type="submit" name="action" value="save">Enregistrer</button><a class="ghost small" href="/tests-produits">Annuler</a></div>
  </form>`;
  return shell({ company, active: 'tests', todo, title: r.org || 'Nouveau test', body, script: CARD_SCRIPT });
}

// Relance guidée : une carte par compte, avec chaque personne passée par la démo.
const GUIDED_STATE = (m) => (m.member_opted_out ? 'A écrit STOP' : m.feedback_mode ? `${(m.scenario_answers || []).length} retour${(m.scenario_answers || []).length > 1 ? 's' : ''}` : m.report ? 'Démo terminée' : m.member_state === 'awaiting_blindspot' ? 'Arrêt à la dernière question' : 'Arrêt après l’accueil');
function guidedCard(rows, base) {
  const r = rows[0];
  const link = `${base}/r/${r.code}`;
  const people = rows.filter((x) => x.member_id);
  const done = people.filter((x) => x.report).length;
  const person = (x) => {
    const m = { first_name: x.member_name, state: x.member_state, report: x.report, opted_out_at: x.member_opted_out };
    const wa = x.member_phone && !x.member_opted_out ? `https://wa.me/${x.member_phone}?text=${encodeURIComponent(defaultMessage(m))}` : null;
    return `<div style="display:flex;gap:10px;align-items:center;justify-content:space-between;border-top:1px solid var(--line);padding-top:10px">
      <div style="min-width:0"><div style="font-weight:600">${esc(x.member_name || 'Sans prénom')}${x.member_wa_name && x.member_wa_name !== x.member_name ? ` <span style="font-weight:400;color:var(--mute)">· ${esc(x.member_wa_name)}</span>` : ''}${x.member_wants_contact ? ' <span style="color:#A4480B;font-size:12px">· veut être recontacté</span>' : ''}</div>
      <div class="meta" style="color:var(--mute);font-size:12.5px">${esc(GUIDED_STATE(x))} · ${esc(ago(x.member_updated_at))}${x.member_contacted ? ' · contacté' : ''}</div></div>
      ${wa ? `<a class="ghost small" href="${esc(wa)}" target="_blank" rel="noopener" data-contacted="${esc(x.member_id)}">${icon('chat', 14)} Écrire</a>` : ''}</div>
      ${r.feedback_mode && Array.isArray(x.scenario_answers) && x.scenario_answers.length ? `<div style="display:flex;flex-direction:column;gap:6px">${x.scenario_answers.map((a) => `<div style="font-size:13.5px;line-height:1.45"><strong>${esc(a.product || 'Produit à confirmer')} :</strong> ${esc(a.answer)}</div>`).join('')}</div>` : ''}`;
  };
  const last = people.find((x) => x.report);
  return `<article class="pc">
  <header><div class="avatar">${esc(initials(r.org))}</div><div class="who"><div class="name">${esc(r.org)}</div><div class="meta">${esc(r.first_name || 'Démo personnelle')} · ${r.views || 0} visite${r.views > 1 ? 's' : ''}, ${r.starts || 0} sur WhatsApp, ${done} terminée${done > 1 ? 's' : ''}</div></div></header>
  ${last ? lemoBlock(last.report) : `<p class="empty-c">${esc(r.pain || 'Rien de reçu pour l’instant.')}</p>`}
  ${people.length ? `<div style="display:flex;flex-direction:column;gap:10px">${people.map(person).join('')}</div>` : ''}
  <footer>
    <button class="wa small" type="button" data-copy="${esc(link)}">${icon('link', 16)} Copier le lien</button>
    <a class="ghost small" href="/relances/${esc(r.id)}">Modifier</a>
    <a class="ghost small" href="${esc(link)}?demo=1" target="_blank" rel="noopener">Aperçu</a>
  </footer>
</article>`;
}

const groupRelances = (rows) => {
  const by = new Map();
  for (const r of rows) { if (!by.has(r.id)) by.set(r.id, []); by.get(r.id).push(r); }
  return [...by.values()].sort((a, b) => (b[0].mode === 'guided') - (a[0].mode === 'guided'));
};
export function relancesView({ company, relances, todo, base, invite }) {
  const body = `${CARD_CSS}<style>.steps-mini{margin:6px 0 0 18px;font-size:13.5px}.steps-mini li{margin-top:6px}.steps-mini .k{font-size:11px;font-weight:600;text-transform:uppercase;color:var(--mute)}.steps-mini .opts{color:var(--mute)}</style>
  <div class="head"><div><h1>Relances</h1><p class="sub">Une démo préparée pour chaque compte, envoyée par vous.</p></div>
    <a class="wa" href="/relances/new">${icon('plus', 16)} Nouvelle démo</a></div>
  <div class="intro"><div><b>Une démo personnelle par compte.</b> Même parcours que la Prospection, dans le thème du compte : la personne saisit son prénom, raconte son expérience, reçoit la synthèse puis « voilà aussi ce qu’on peut faire ». Vous indiquez le contexte, l’IA prépare le parcours, vous ajustez.</div></div>
  <section class="cards" style="margin-top:20px">${groupRelances(relances).map((g) => (g[0].mode === 'guided' ? guidedCard(g, base) : g.map((r) => relanceCard(r, base, invite)).join(''))).join('') || '<div class="empty">Aucune relance pour l’instant.</div>'}</section>`;
  return shell({ company, active: 'relances', todo, title: 'Relances', body, script: CARD_SCRIPT });
}

// Ski test grand public ZAG : QR codes par paire, parcours, et fiches magasin qui se remplissent en direct.
export function skiTestView({ company, todo, skis, tests, links }) {
  const pill = (t, c = '#F1F1F4', f = 'var(--ink)') => `<span style="display:inline-block;background:${c};color:${f};border-radius:999px;padding:2px 9px;font-size:12px;font-weight:600;margin:0 4px 4px 0">${esc(t)}</span>`;
  const qr = skis.map((s, i) => `<div style="border:1px solid var(--line);border-radius:12px;background:#fff;padding:12px;text-align:center">
      <img src="/ski-test/qr/${i}.png" alt="QR ${esc(s.name)}" style="width:100%;max-width:160px;aspect-ratio:1">
      <div style="font-weight:700;margin-top:6px">${esc(s.name)} · ${s.length} cm</div>
      <div style="display:flex;gap:6px;justify-content:center;margin-top:8px;flex-wrap:wrap">
        <a class="wa" style="padding:6px 10px;font-size:13px" href="${esc(links[i])}" target="_blank" rel="noopener">Ouvrir</a>
        <button type="button" class="ghost" style="padding:6px 10px;font-size:13px" data-copy="${esc(links[i])}">Copier le lien</button>
      </div></div>`).join('');
  const steps = [
    ['Au stand', 'QR code collé sur la paire', 'Le message prérempli contient le modèle et la longueur, et l’accord pour être recontacté par ZAG et ses magasins.'],
    ['LEMO', 'Niveau, puis taille', 'Deux boutons, 10 secondes. Un skieur qui teste une deuxième paire ne répond pas deux fois.'],
    ['Au retour', 'Ressenti en vocal ou par écrit', 'Avec ses mots : « j’avais du mal à le faire tourner ». Pas besoin de vocabulaire technique.'],
    ['IA', 'Diagnostic', 'L’IA traduit ses mots (trop long, trop raide…) en tenant compte de son niveau et de sa taille.'],
    ['Guide des tailles', 'Longueur conseillée', 'Calculée par le code à partir du guide des tailles, jamais inventée par l’IA.'],
    ['LEMO', 'Réponse au skieur + fiche magasin', 'Le skieur reçoit le conseil et un bouton « Réserver un essai ». Le magasin reçoit sa fiche en notification.'],
  ].map(([who, title, text]) => `<div style="border:1px solid var(--line);border-radius:12px;background:#fff;padding:10px 12px"><div style="font-size:11px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--mute)">${who}</div><div style="font-weight:600">${title}</div><div style="font-size:13px;color:var(--mute);margin-top:4px">${text}</div></div>`).join('');
  const stateLabel = { awaiting_level: 'Vient de scanner', awaiting_height: 'Répond aux questions', awaiting_feedback: 'En train de skier', awaiting_choice: 'Conseil envoyé', done: 'Terminé' };
  const card = (t) => {
    const a = t.analysis || null;
    return `<article style="border:1px solid var(--line);border-radius:14px;background:#fff;padding:14px 16px;margin-bottom:10px">
      <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap">
        <div><strong style="font-size:16px">${esc(t.name || 'Testeur')}</strong> <span style="color:var(--mute);font-size:13px">${esc([t.level, t.height_label].filter(Boolean).join(' · '))}</span></div>
        <div style="font-size:12.5px;color:var(--mute)">${esc(stateLabel[t.state] || t.state)} · ${new Date(t.updated_at).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</div>
      </div>
      <div style="margin-top:6px">${pill(`${t.ski} · ${t.length} cm`, '#111', '#fff')}${a ? pill(VERDICT[a.verdict] || a.verdict) + (a.issue && a.issue !== 'aucun' ? pill(ISSUE[a.issue] || a.issue, '#FDECEC', '#9B1C1C') : '') + (t.reco_length ? pill(`Conseil : ${t.reco_length} cm`, '#E7F6EC', '#16643A') : '') : ''}${t.booked ? pill('Veut passer au magasin', '#FFF4D6', '#7A5200') : t.booked === false ? pill('Pas pour l’instant') : ''}</div>
      ${t.feedback ? `<div style="margin-top:8px;background:#F6F6F8;border-radius:10px;padding:9px 12px;font-size:14px;line-height:1.5;white-space:pre-wrap">${esc(t.feedback)}</div>` : ''}
      ${a ? `<div style="margin-top:8px;font-size:13.5px"><strong>Analyse IA :</strong> ${esc(a.summary)}</div>` : ''}
      ${a ? `<details style="margin-top:8px"><summary style="cursor:pointer;font-size:13px;color:var(--mute)">Fiche envoyée au magasin</summary><pre style="white-space:pre-wrap;font:13px/1.5 inherit;background:#F6F6F8;border-radius:10px;padding:9px 12px;margin-top:6px">${esc(t.card)}</pre></details>` : ''}
      ${t.phone ? `<div style="margin-top:8px"><a class="wa" style="padding:6px 10px;font-size:13px" href="https://wa.me/${esc(t.phone)}" target="_blank" rel="noopener">${icon('chat', 14)} Recontacter</a></div>` : ''}
    </article>`;
  };
  const analysed = tests.filter((t) => t.analysis);
  const stat = (n, l) => `<div style="border:1px solid var(--line);border-radius:12px;background:#fff;padding:10px 14px"><div style="font-size:22px;font-weight:700">${n}</div><div style="font-size:12.5px;color:var(--mute)">${l}</div></div>`;
  const body = `<div class="head"><div><h1>Ski test ZAG</h1><p class="sub">Journées de test grand public à Chamonix : un QR code par paire, le ressenti du skieur, le conseil de taille et la fiche au magasin, sans intervention humaine. La page se met à jour toute seule.</p></div></div>
  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin:14px 0">
    ${stat(tests.length, 'Skieurs')}${stat(analysed.length, 'Ressentis analysés')}${stat(analysed.filter((t) => t.reco_length).length, 'Conseils de taille')}${stat(tests.filter((t) => t.booked).length, 'Veulent passer au magasin')}
  </div>
  <h2 style="font-size:16px;margin:18px 0 8px">Fiches magasin, en direct</h2>
  <div data-live>${tests.length ? tests.map(card).join('') : '<p style="color:var(--mute)">Aucun skieur pour l’instant. Scannez un QR code ci-dessous pour essayer.</p>'}</div>
  <h2 style="font-size:16px;margin:22px 0 8px">QR codes à coller sur les paires</h2>
  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px">${qr}</div>
  <details style="margin-top:18px"><summary style="cursor:pointer;font-weight:600">Le parcours</summary>
    <div style="display:grid;gap:8px;margin-top:10px">${steps}</div>
    <p style="font-size:13px;color:var(--mute);margin-top:10px">Longueurs disponibles et règle de taille (débutant : taille - 15 cm, intermédiaire : - 8 cm, confirmé : taille) à remplacer par le guide des tailles ZAG. Tout se passe dans les 24 h après le message du skieur : aucun modèle Meta payant nécessaire.</p>
  </details>
  <form method="post" action="/ski-test/effacer" style="margin-top:22px" onsubmit="return confirm('Effacer toutes les fiches du ski test ?')"><button class="ghost" type="submit">Effacer les fiches (remise à zéro de la démo)</button></form>`;
  const script = `document.querySelectorAll('[data-copy]').forEach(b=>b.onclick=()=>{navigator.clipboard.writeText(b.dataset.copy);b.textContent='Copié';setTimeout(()=>b.textContent='Copier le lien',1500)});
setInterval(async()=>{if(document.querySelector('details[open] pre'))return;try{const r=await fetch(location.href);const d=new DOMParser().parseFromString(await r.text(),'text/html');const n=d.querySelector('[data-live]');const o=document.querySelector('[data-live]');if(n&&o&&n.innerHTML!==o.innerHTML){o.innerHTML=n.innerHTML;const s=d.querySelectorAll('.head + div')[0];const so=document.querySelectorAll('.head + div')[0];if(s&&so)so.innerHTML=s.innerHTML;}}catch{}},5000);`;
  return shell({ company, active: 'skitest', todo, title: 'Ski test ZAG', body, script });
}
const VERDICT = { adore: 'A adoré', bien: 'A aimé', mitige: 'Mitigé', pas_pour_moi: 'Pas pour lui' };
const ISSUE = { trop_long: 'Trop long pour lui', trop_court: 'Trop court pour lui', trop_raide: 'Trop raide', trop_souple: 'Trop souple', trop_lourd: 'Trop lourd', autre: 'Souci à préciser' };
