// Circuit « relance » : un lien unique préparé par le fondateur pour un compte (UTMB, Accor Arena…).
// Lien /r/CODE -> « Bonjour David, Florio vous a préparé une démo LEMO » -> WhatsApp
// -> moment marquant (question pensée pour son monde) -> relance angle mort -> synthèse
// -> campagne DÉJÀ rédigée pour son public (bénévoles, invités VIP…), à transférer en une touche
// -> retours à chaud -> fin de démo avec « Contacter LEMO ». Pas de test A/B, pas d'invitations en cascade.
import crypto from 'node:crypto';
import { config } from './config.js';
import { query, one } from './db.js';
import { reply, recordInbound, phoneHash, keepTyping, react, smileyFor } from './conversation.js';
import { relanceDraft, scenarioDraft, scenarioReport, relanceFill, relanceStudio, blindSpotQuestion, guidedDraft } from './llm.js';
import { notifyNewFeedback, notifyDemoStarted, notifyContactRequest } from './notify.js';
import { forwardMessage, logEvent } from './campaigns.js';
import { FOUNDER_CONTACT } from './onboarding.js';

const PAUSE_MS = Number(process.env.ONBOARDING_PAUSE_MS ?? 900);
const pause = (ms) => { keepTyping(); return new Promise((r) => setTimeout(r, ms)); }; // les « … » restent affichés entre deux messages
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from(crypto.randomBytes(6), (b) => CODE_CHARS[b % CODE_CHARS.length]).join('');
async function uniqueCode(table) {
  for (let i = 0; i < 8; i++) {
    const c = newCode();
    if (!(await one(`select 1 from ${table} where code=$1`, [c]))) return c;
  }
  throw new Error('code introuvable');
}

// Message prérempli : « Hey LEMO, c'est Théo ! (ABC123) ». L'ancien format « (relance ABC123) » reste reconnu.
// Démo générique (prospection) : fin à trois choix. Team LEMO (Florio) sur WhatsApp, 5 invitations, campagne à 3 personnes.
export const CAPTAIN_EMAIL = 'florio@lemohq.com';
export const CAPTAIN_SUBJECT = 'J’ai testé LEMO, c’est génial !';
export const CAPTAIN_WA = '33685531739'; // Florio, team LEMO
const CAPTAIN_TEXT = 'Bonjour Florio, je viens de tester LEMO, je trouve ça génial. Je souhaiterais avoir plus d’informations.';
export const captainUrl = () => `https://wa.me/${CAPTAIN_WA}?text=${encodeURIComponent(CAPTAIN_TEXT)}`;
const GENERIC_INVITES = 3; // invitations par personne
const TEAM_INVITES = 100000; // équipe LEMO : pas de limite en pratique
// Invitations illimitées : liste gérée dans le CRM (onglet « Illimités »).
export const normPhone = (p) => {
  let d = String(p || '').replace(/[^0-9]/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.length === 10 && d.startsWith('0')) d = `33${d.slice(1)}`; // numéro français saisi « 06… »
  return d;
};
const isTeam = async (phone) => Boolean(normPhone(phone) && (await one('select 1 from unlimited_inviters where phone=$1', [normPhone(phone)])));
const invitesFor = async (phone) => ((await isTeam(phone)) ? TEAM_INVITES : GENERIC_INVITES);
export async function listUnlimited() {
  return query(`select u.*, m.first_name as demo_name, m.state, m.invite_code,
      (select count(*)::int from members x where x.invited_by=m.id) as invited
    from unlimited_inviters u left join members m on m.phone=u.phone order by u.created_at`);
}
export async function addUnlimited(name, phone) {
  const p = normPhone(phone);
  const n = String(name || '').trim().slice(0, 80);
  if (p.length < 8 || !n) return false;
  await query('insert into unlimited_inviters (phone, name) values ($1,$2) on conflict (phone) do update set name=excluded.name', [p, n]);
  await query('update members set invites_total=$2 where phone=$1', [p, TEAM_INVITES]);
  return true;
}
export async function removeUnlimited(phone) {
  const p = normPhone(phone);
  await query('delete from unlimited_inviters where phone=$1', [p]);
  await query('update members set invites_total=$2 where phone=$1 and invites_total>=$3', [p, GENERIC_INVITES, TEAM_INVITES]);
}
export const GENERIC_CAMPAIGN_CAP = 3; // réponses par campagne
const CONTACT_RE = /coordonn|contact|num[ée]ro|t[ée]l[ée]phone|appeler|joindre|mail|rendez-vous|rdv|parler/i;
// Message transféré par la personne : ni « tu » ni « vous », un angle entreprise, et une mention de confidentialité.
// Démo guidée : la démo générique (restaurant) ou une relance « guidée » préparée pour un compte.
export const isGuided = (r) => Boolean(r && (r.generic || r.mode === 'guided'));
// Partage : uniquement le lien (l'aperçu fait le travail), la personne ajoute son propre mot. Un texte tout prêt
// faisait « message automatique » et inquiétait (arnaque ?).
export const shareLink = (code, r = null) => `${config.publicUrl}/r/${r && !r.generic && r.code ? r.code : 'LEMO'}/${code}`;
export const genericShareText = (code, r = null) => shareLink(code, r);

export const RELANCE_RE = /\((?:[Rr]elance\s+)?([A-Z0-9]{4,6})(?:\s+([A-Z0-9]{6}))?\)/; // (CODE) ou (CODE INVITEUR)
// Message prérempli. « {prenom} » est remplacé par le prénom saisi sur la page ; sans prénom, la mention disparaît.
const fillPrenom = (t, prenom = '') => (prenom ? t.replace('{prenom}', prenom) : t.replace(/,?\s*c['’]est \{prenom\}/, '').replace('{prenom}', ''));
export const relanceText = (r, inviter = null, prenom = '') => `${fillPrenom(r.wa_message || `Hey LEMO, c'est ${r.first_name} !`, prenom)} (${r.code}${inviter ? ` ${inviter}` : ''})`;
// Prénom écrit dans le message d'arrivée (« … c'est Danielle. »), sinon le nom du profil WhatsApp.
const NAME_RE = /c['’]est\s+([A-Za-zÀ-ÿ' -]{2,30}?)\s*[.!,(]/i;
// Message prérempli de la démo générique, sans code : « Bonjour LEMO, c'est X. Je souhaite tester l'analyse émotionnelle. »
// … ou, pour une relance guidée : « Je souhaite tester la démo LEMO pour ATMB. »
export const GENERIC_OPTIN_RE = /souhaite (?:tester (?:l['’]analyse [ée]motionnelle|la d[ée]mo LEMO)|laisser un avis)|je teste les produits \S+/i;
const FEEDBACK_ORG_RE = /je teste les produits ([^\s,.]+)/i;
const ORG_RE = /(?:la d[ée]mo LEMO pour|laisser un avis sur) (.+?)[.!]?\s*$/i;
export const normName = (n) => String(n || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '').slice(0, 30);
// Retrouve l'invitant d'après le prénom saisi sur la page dans les 6 dernières heures (sinon : lien principal, sans invitant).
// Message d'arrivée personnalisé (ex. texte d'engagement des testeurs), reconnu tel quel (casse et ponctuation finale ignorées).
export async function customOptIn(text) {
  return one(`select code from relances where (mode='guided' or (mode='scenario' and scenario_ready)) and not draft and wa_message is not null
    and lower(regexp_replace(trim(wa_message), '[.!\\s]+$', '')) = lower(regexp_replace(trim($1), '[.!\\s]+$', ''))
    order by created_at desc limit 1`, [String(text || '')]);
}
// La démo (générique ou guidée) est retrouvée par le prénom noté par la page, sinon par le nom du compte dans le message.
export async function genericOptIn(msg) {
  const body = String(msg.body || '');
  const name = normName(body.match(NAME_RE)?.[1]);
  const p = name ? await one(`select id, inviter_code, relance_id from pending_invites where name_norm=$1 and created_at > now() - interval '6 hours' order by created_at desc limit 1`, [name]) : null;
  if (p) await query('delete from pending_invites where id=$1', [p.id]);
  let r = p?.relance_id ? await one('select code from relances where id=$1 and not draft', [p.relance_id]) : null;
  const org = (body.match(ORG_RE) || body.match(FEEDBACK_ORG_RE))?.[1]?.trim();
  // Message d'arrivée personnalisé (ex. texte d'engagement des testeurs) : reconnu tel quel.
  if (!r) r = await customOptIn(body);
  if (!r && org) r = await one(`select code from relances where mode='guided' and not draft and (lower(org)=lower($1) or lower(org) like lower($1) || ' %') order by (lower(org)=lower($1)) desc, created_at desc limit 1`, [org]);
  if (!r) r = await one('select code from relances where generic and not draft order by created_at limit 1');
  if (!r) return null;
  return welcomeRelance(msg, r.code, p?.inviter_code || null);
}
const firstWord = (n) => String(n || '').trim().split(/\s+/)[0] || '';
export async function relanceExists(code) {
  return Boolean(await one('select 1 from relances where code=$1', [String(code).toUpperCase()]));
}
const clean = (v, n = 2000) => String(v ?? '').trim().slice(0, n);

// ---------- Côté CRM ----------
// Les champs laissés vides (question du moment, campagne) sont rédigés par l'IA à partir de la fiche.
export async function saveRelance(input, id = null) {
  const f = {
    org: clean(input.org, 120),
    first_name: clean(input.first_name, 60),
    role: clean(input.role, 120) || null,
    phone: clean(input.phone, 30).replace(/[^0-9]/g, '') || null,
    audience: clean(input.audience, 200),
    pain: clean(input.pain, 2000) || null,
    context: clean(input.context, 3000) || null,
    moment_question: clean(input.moment_question, 400),
    campaign_title: clean(input.campaign_title, 80),
    campaign_subject: clean(input.campaign_subject, 160),
    campaign_question: clean(input.campaign_question, 400),
    campaign_pitch: clean(input.campaign_pitch, 400) || null,
  };
  if (!f.org || !f.first_name || !f.audience) throw new Error('Organisation, prénom et public sont obligatoires.');
  if (!f.moment_question || !f.campaign_question || !f.campaign_title || !f.campaign_subject || (f.pain && !f.campaign_pitch)) {
    const d = await relanceDraft({ org: f.org, firstName: f.first_name, role: f.role, audience: f.audience, pain: f.pain, context: f.context });
    f.moment_question ||= d.moment_question;
    f.campaign_title ||= d.campaign_title;
    f.campaign_subject ||= d.campaign_subject;
    f.campaign_question ||= d.campaign_question;
    if (f.pain) f.campaign_pitch ||= d.campaign_pitch || null;
  }
  const cols = Object.keys(f);
  if (id) {
    await query(`update relances set ${cols.map((c, i) => `${c}=$${i + 2}`).join(', ')}, updated_at=now() where id=$1`, [id, ...cols.map((c) => f[c])]);
    return one('select * from relances where id=$1', [id]);
  }
  const code = await uniqueCode('relances');
  return one(`insert into relances (code, ${cols.join(', ')}) values ($1, ${cols.map((_, i) => `$${i + 2}`).join(', ')}) returning *`, [code, ...cols.map((c) => f[c])]);
}

// Message prêt pour envoyer le lien depuis le WhatsApp du fondateur.
export function relanceInvite(r) {
  if (r.mode === 'scenario') return `Bonjour ${r.first_name}, suite à notre échange, j'ai préparé pour ${r.org} une démo LEMO sur WhatsApp : vous vivez en deux minutes ce que vivraient ${r.audience}. Voici votre lien : ${config.publicUrl}/r/${r.code}`;
  return `Bonjour ${r.first_name}, j'ai préparé pour ${r.org} une démo LEMO de deux minutes, directement sur WhatsApp. Vous la vivez vous-même, puis vous la faites vivre à votre public (${r.audience}). Voici votre lien : ${config.publicUrl}/r/${r.code}`;
}

// ---------- Relance guidée : formulaire simple (contexte, puis parcours préparé par l'IA, modifiable) ----------
const GUIDED_FIELDS = ['moment_question', 'objective', 'last_question', 'example_story', 'quick_answer', 'outro'];
async function orgCode(org) {
  const base = String(org || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  if (base.length >= 4 && !(await one('select 1 from relances where code=$1', [base]))) return base;
  for (let i = 2; i < 10 && base.length >= 3; i++) {
    const c = `${base.slice(0, 5)}${i}`;
    if (!(await one('select 1 from relances where code=$1', [c]))) return c;
  }
  return uniqueCode('relances');
}
export async function saveGuided(input, id = null, { fill = false } = {}) {
  const f = {
    org: clean(input.org, 120),
    first_name: clean(input.first_name, 60),
    pain: clean(input.pain, 3000) || null,
    moment_question: clean(input.moment_question, 600),
    objective: clean(input.objective, 600) || null,
    last_question: clean(input.last_question, 300) || null,
    example_story: clean(input.example_story, 800) || null,
    quick_answer: clean(input.quick_answer, 1500) || null,
    wa_message: clean(input.wa_message, 400) || null,
    cta_text: clean(input.cta_text, 900) || null,
    cta_label: clean(input.cta_label, 20) || null,
    cta_url: /^https?:\/\//i.test(clean(input.cta_url, 500)) ? clean(input.cta_url, 500) : null,
    cta_echo: input.cta_echo === 'on' || input.cta_echo === true || input.cta_echo === 'true',
    review_mode: input.review_mode === 'on' || input.review_mode === true || input.review_mode === 'true',
    feedback_mode: input.feedback_mode === 'on' || input.feedback_mode === true || input.feedback_mode === 'true',
    // Produits : « nom court | description », ou « Famille : nom court » pour le choix en deux étapes (famille puis produit).
    products: JSON.stringify(String(input.products || '').split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 60).map((l, i) => {
      const fm = l.match(/^([^:|]{2,24})\s*:\s*(.+)$/);
      const [title, description] = (fm ? fm[2] : l).split('|').map((x) => x.trim());
      return { id: `prod_${i + 1}`, title: title.slice(0, 24), description: (description || '').slice(0, 72), ...(fm ? { family: fm[1].trim() } : {}) };
    })),
    feedback_wait_s: Math.max(0, Math.min(600, Number(input.feedback_wait_s) || 0)),
    flow_id: clean(input.flow_id, 40).replace(/[^0-9]/g, '') || null,
    choice_ack: clean(input.choice_ack, 900) || null,
    list_button: clean(input.list_button, 20) || null,
    outro: clean(input.outro, 1500) || null,
  };
  if (!f.org || !f.pain) throw new Error('Indiquez l’entreprise et le contexte : qui on veut intégrer, et pourquoi.');
  let note = '';
  if (fill || GUIDED_FIELDS.some((k) => !f[k])) {
    const d = await guidedDraft({ org: f.org, context: f.pain });
    for (const k of GUIDED_FIELDS) if (fill || !f[k]) f[k] = d[k];
    note = 'L’IA a préparé le parcours à partir du contexte. Relisez, ajustez si besoin, puis enregistrez.';
  }
  const cols = Object.keys(f);
  let r;
  if (id) {
    await query(`update relances set ${cols.map((c, i) => `${c}=$${i + 2}`).join(', ')}, mode='guided', draft=false, updated_at=now() where id::text=$1`, [id, ...cols.map((c) => f[c])]);
    r = await one('select * from relances where id::text=$1', [id]);
  } else {
    const code = await orgCode(f.org);
    r = await one(`insert into relances (code, mode, audience, campaign_title, campaign_subject, campaign_question, ${cols.join(', ')})
      values ($1, 'guided', '', '', '', '', ${cols.map((_, i) => `$${i + 2}`).join(', ')}) returning *`, [code, ...cols.map((c) => f[c])]);
  }
  return { relance: r, note };
}

export async function listRelances() {
  const rows = await query(`select r.*,
      m.id as member_id, m.state as member_state, m.updated_at as member_updated_at, m.report, m.experience, m.followup, m.blindspot, m.scenario_answers, m.first_name as member_name, m.phone as member_phone,
      m.wants_contact_at as member_wants_contact, m.wa_name as member_wa_name, m.opted_out_at as member_opted_out, m.contacted_at as member_contacted,
      (select count(*)::int from ab_events e where e.member_id=m.id and e.kind='forward_click') as forwarded,
      (select count(*)::int from campaign_responses x join campaigns c on c.id=x.campaign_id where c.member_id=m.id) as participants,
      (select count(*)::int from campaign_responses x join campaigns c on c.id=x.campaign_id where c.member_id=m.id and x.state='done') as answers,
      (select count(*)::int from ab_events e where e.member_id=m.id and e.kind='referent_click') as contacted_lemo,
      (select count(*)::int from relance_events v where v.relance_id=r.id and v.kind='view') as views,
      (select count(*)::int from relance_events v where v.relance_id=r.id and v.kind='start') as starts
    from relances r left join members m on m.relance_id=r.id
    where not r.generic
    order by coalesce(m.updated_at, r.updated_at, r.created_at) desc`);
  for (const r of rows) if (typeof r.report === 'string') r.report = JSON.parse(r.report);
  return rows;
}

// ---------- Côté WhatsApp ----------
export async function welcomeRelance(msg, code, inviterCode = null) {
  if (!(await recordInbound(msg, { role: 'unknown' }))) return 'ignored:duplicate';
  const r = await one('select * from relances where code=$1', [String(code).toUpperCase()]);
  if (!r) {
    await reply(msg.phone, "Ce lien de démo n'est plus valable. Florio vous en enverra un nouveau.");
    return 'relance_unknown';
  }
  const scenario = isScenario(r);
  if (r.draft || (!scenario && !r.moment_question)) {
    await reply(msg.phone, "Cette démo est en cours de préparation. Florio vous renvoie le lien dès qu'elle est prête.");
    return 'relance_draft';
  }
  const hash = phoneHash(msg.phone);
  // Lien d'invitation d'une personne (/r/LEMO/CODE) : 5 invitations au plus, puis le lien ne sert plus.
  let inviter = null;
  if (isGuided(r) && inviterCode) {
    inviter = await one('select id, invites_total, phone from members where invite_code=$1 and phone_hash<>$2', [String(inviterCode).toUpperCase(), hash]);
    const already = inviter && (await one('select 1 from members where phone_hash=$1 and invited_by=$2', [hash, inviter.id]));
    if (inviter && !already) {
      const { n } = await one('select count(*)::int as n from members where invited_by=$1', [inviter.id]);
      if (!(await isTeam(inviter.phone)) && n >= (inviter.invites_total || GENERIC_INVITES)) {
        await reply(msg.phone, "Ce lien d'invitation a déjà été utilisé par le nombre maximum de personnes. Demandez à la personne qui vous l'a envoyé de vous inviter autrement.");
        return 'invite_full';
      }
    }
  }
  await query(
    `insert into members (phone_hash, phone, first_name, track, relance_id, invites_total, state, scenario_step, scenario_answers, invited_by) values ($1,$2,$3,'relance',$4,$6,$5,null,'[]'::jsonb,$7)
     on conflict (phone_hash) do update set phone=excluded.phone, first_name=excluded.first_name, track='relance', relance_id=excluded.relance_id, invited_by=coalesce(members.invited_by, excluded.invited_by),
       invites_total=excluded.invites_total, opted_out_at=null, sector=null, state=excluded.state,
       scenario_step=null, scenario_answers='[]'::jsonb, report=null, experience=null, followup=null, blindspot=null, updated_at=now()`,
    // Lien partagé (scénario) : chaque personne garde le nom de son profil WhatsApp, pour savoir qui a fait la démo.
    [hash, msg.phone, isGuided(r) ? (String(msg.body || '').match(NAME_RE)?.[1]?.trim() || msg.profileName || null) : scenario && msg.profileName ? msg.profileName : r.first_name, r.id, scenario ? 'in_scenario' : 'awaiting_experience', isGuided(r) ? await invitesFor(msg.phone) : 5, inviter?.id || null],
  );
  await query('delete from opt_outs where phone_hash=$1', [hash]);
  if (msg.profileName) await query('update members set wa_name=$2 where phone_hash=$1', [hash, String(msg.profileName).slice(0, 120)]);
  const m = await one('select * from members where phone_hash=$1', [hash]);
  await logEvent(m.id, 'R', 'relance_start');
  await query(`insert into relance_events (relance_id, kind, source) values ($1,'start',$2)`, [r.id, inviter ? String(inviterCode).toUpperCase() : null]).catch(() => {});
  if (!r.generic) notifyDemoStarted({ firstName: m.first_name || r.first_name, org: r.org }).catch((e) => console.error('[alerte]', e.message));
  if (scenario) {
    await runScenario(msg.phone, m, r, 0);
    return 'scenario_welcome';
  }
  const lines = isGuided(r) ? [
    `Bonjour${firstWord(m.first_name) ? ` ${firstWord(m.first_name)}` : ''}, je suis LEMO, le moteur d'analyse émotionnelle en temps réel : avant, pendant et après chaque expérience. ${r.generic ? 'Je vous ai préparé cette démo.' : 'Je vous ai préparé une démo.'}`,
    `${r.moment_question}\n\n_Vos réponses restent confidentielles. Écrivez STOP à tout moment pour tout arrêter._`,
  ] : [
    `Bonjour ${r.first_name}. Je suis LEMO, le moteur d'analyse émotionnelle en temps réel : avant, pendant et après chaque expérience. Florio vous a préparé cette démo pour ${r.org}.`,
    "Elle se fait en deux temps : vous la vivez vous-même, puis vous la faites vivre à votre public. Vos réponses restent confidentielles. Écrivez STOP à tout moment pour tout arrêter.",
    r.moment_question,
  ];
  // Retours produits : un seul message d'accueil, puis chaque retour reçoit la liste des produits.
  if (r.mode === 'guided' && r.feedback_mode) {
    await reply(msg.phone, r.cta_text || `Bien reçu ! Vous pouvez dès maintenant partager vos observations sur les produits ${r.org} : texte, photo ou vocal.`);
    return 'relance_welcome';
  }
  // Mode avis : deux portes. Noter en 1 clic (lien Google direct), ou dicter son avis (LEMO le met au propre).
  if (isGuided(r) && !r.generic && r.review_mode) {
    lines.splice(0, lines.length,
      `Bonjour${firstWord(m.first_name) ? ` ${firstWord(m.first_name)}` : ''}, je suis LEMO, le moteur d'analyse émotionnelle en temps réel : avant, pendant et après chaque expérience. Je vous ai préparé une démo.\n\n${r.moment_question}`,
      { text: r.cta_text || 'Merci ! Votre avis aide d’autres clients à choisir. Notez-nous en 1 clic :', cta: { text: String(r.cta_label || 'Noter sur Google').slice(0, 20), url: r.cta_url || `${config.publicUrl}/avis-demo` } },
      'Envie d’en dire plus ? Dictez votre avis en vocal : je le mets au propre pour vous.\n\n_Vos réponses restent confidentielles. Écrivez STOP à tout moment pour tout arrêter._');
  }
  // Relance guidée avec réponse type : un bouton « Réponse rapide » sous la question d'ouverture.
  const quick = isGuided(r) && !r.generic && r.quick_answer;
  for (const [i, line] of lines.entries()) {
    if (i) await pause(PAUSE_MS);
    const last = i === lines.length - 1;
    if (typeof line === 'object') await reply(msg.phone, line.text, { cta: line.cta });
    else if (quick && last) await reply(msg.phone, `${line}\n_Pressé ? Touchez « Réponse rapide » : LEMO répond pour vous._`, { buttons: [{ id: 'quick_answer', title: 'Réponse rapide' }] });
    else await reply(msg.phone, line);
  }
  return 'relance_welcome';
}

// Après la synthèse : la campagne préparée pour son public, prête à transférer.
export async function relanceEnding(member, phone) {
  const r = await one('select * from relances where id=$1', [member.relance_id]);
  if (!r) return;
  if (isGuided(r)) {
    // Relance guidée : fin du test sur « voilà aussi ce qu'on peut faire », sans boutons (contact déjà connu).
    if (!r.generic) {
      if (r.outro) await reply(phone, r.outro);
      return;
    }
    await reply(
      phone,
      'Cette petite démo vous a plu ?\nEnvie d’en savoir plus : la team LEMO peut vous recontacter. Vous pouvez aussi inviter 3 personnes à tester.',
      { buttons: [{ id: 'gen_captain', title: 'Être recontacté' }, { id: 'gen_invite', title: 'Inviter 3 personnes' }] },
    );
    return;
  }
  // Une campagne neuve à chaque démo terminée (une démo refaite ne reprend pas l'ancienne).
  let c = await one(`select * from campaigns where member_id=$1 and created_at > now() - interval '2 minutes' order by created_at desc limit 1`, [member.id]);
  if (!c) {
    const code = await uniqueCode('campaigns');
    const forward = forwardMessage({ leader: r.generic ? null : r.first_name, register: 'vous', subject: r.campaign_subject, code });
    c = await one(
      `insert into campaigns (code, member_id, topic, title, subject, register, question, forward_message) values ($1,$2,$3,$4,$5,'vous',$6,$7) returning *`,
      [code, member.id, `${r.org} · ${r.audience}`, r.campaign_title, r.campaign_subject, r.campaign_question, forward],
    );
  }
  await logEvent(member.id, 'R', 'campaign_created');
  await reply(
    phone,
    `*À vous de le faire vivre*\nNous avons préparé une campagne pour ${r.org}.\n*Pour :* ${r.audience}\n*Sujet :* ${c.title}\n*La question :* « ${c.question} »${r.campaign_pitch ? `\n\n${r.campaign_pitch}` : ''}\n\nTouchez le bouton et choisissez une ou plusieurs personnes, ${member.invites_total || 5} au maximum : le message est prêt. Les premiers retours arrivent en quelques minutes, ici, sans leur numéro.`,
    { cta: { text: 'Envoyer la campagne', url: `${config.publicUrl}/go/c/${c.code}`, footer: `${member.invites_total || 5} personnes maximum · sans leur numéro` } },
  );
}

// ---------- Scénario sur mesure : le prospect vit l'expérience de son public ----------
// Ex. Plenitude Arena : Théo est un invité VIP ; l'assistant de l'Arena l'accueille, donne les dernières infos,
// pose une question à 20 minutes de la fin, puis le lendemain. Temps accéléré : chaque étape suit sa réponse.
// Ensuite : ce que la marque aurait capté, son avis sur la démo, et « Contacter LEMO ».
const WAITS = ['question', 'buttons', 'followup', 'multi'];
// Choix multiples (« 1 et 4 », « tout ») : WhatsApp n'a pas de cases à cocher hors formulaire (Flow).
const multiText = (s) => `${s.text}\n\n${s.options.map((o, i) => `${i + 1}. ${o}`).join('\n')}\n\nRépondez avec les numéros, par exemple : 1 et ${Math.min(4, s.options.length)}. Ou « tout ».`;
export function parseMulti(text, options) {
  const t = String(text || '').toLowerCase();
  if (/\b(tout|tous|toutes|all)\b/.test(t)) return [...options];
  const picked = new Set();
  for (const m of t.matchAll(/\b(\d{1,2})\b/g)) { const i = Number(m[1]) - 1; if (options[i]) picked.add(i); }
  const norm = (x) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  // Par nom : le premier mot de chaque choix (« tunnel », « Chamonix »…).
  options.forEach((o, i) => { const w = norm(o.trim().split(/[\s↔,/(]+/)[0] || ''); if (w.length > 3 && new RegExp(`\\b${w}\\b`).test(norm(t))) picked.add(i); });
  return [...picked].sort((a, b) => a - b).map((i) => options[i]);
}
export const isScenario = (r) => r?.mode === 'scenario' && r.scenario_ready && !r.draft && Array.isArray(r.scenario) && r.scenario.some((s) => WAITS.includes(s.kind));
const stepText = (s) => `${s.when ? `_${s.when}_\n` : ''}${s.text}`;

// Envoie les messages à partir de « from » jusqu'à la prochaine question (incluse), puis attend la réponse.
async function runScenario(phone, member, r, from) {
  const steps = r.scenario;
  for (let i = from; i < steps.length; i++) {
    const s = steps[i];
    if (i > from) await pause(PAUSE_MS * (s.when ? 2 : 1));
    if (s.kind === 'followup') {
      // Relance écrite en direct par LEMO sur la dernière réponse, selon la consigne du fondateur.
      const last = (member.scenario_answers || []).at(-1);
      if (!last) continue;
      const { question } = await blindSpotQuestion({ experience: last.answer, firstName: member.first_name, register: 'vous', account: r.pain ? { org: r.org, pain: r.pain } : null, instruction: s.text });
      await reply(phone, stepText({ ...s, text: question }));
      await query(`update members set state='in_scenario', scenario_step=$2, followup=$3, updated_at=now() where id=$1`, [member.id, i, question]);
      return;
    }
    if (s.kind === 'note') { await reply(phone, `_${s.text}_`); continue; }
    if (s.kind === 'multi' && s.options?.length) {
      // Avec un formulaire WhatsApp publié : de vraies cases à cocher. Sinon : liste numérotée.
      if (s.flow?.id) await reply(phone, stepText(s), { flow: { id: s.flow.id, cta: s.flow.cta || 'Choisir', screen: s.flow.screen || 'START', token: `${r.code}:${member.id}` } });
      else await reply(phone, stepText({ ...s, text: multiText(s) }));
      await query(`update members set state='in_scenario', scenario_step=$2, updated_at=now() where id=$1`, [member.id, i]);
      return;
    }
    if (s.kind === 'buttons' && s.options?.length) await reply(phone, stepText(s), { buttons: s.options.slice(0, 3).map((t, k) => ({ id: `scn_${i}_${k}`, title: t })) });
    else if (s.cta?.text) {
      // Bouton lien sous le message ; « share » ouvre WhatsApp avec un texte à transférer ({link} = lien de la démo).
      const url = s.cta.share ? `https://wa.me/?text=${encodeURIComponent(s.cta.share.replace('{link}', `${config.publicUrl}/r/${r.code}`))}` : s.cta.url;
      await reply(phone, stepText(s), { cta: { text: s.cta.text, url } });
    } else await reply(phone, stepText(s));
    if (WAITS.includes(s.kind)) {
      await query(`update members set state='in_scenario', scenario_step=$2, updated_at=now() where id=$1`, [member.id, i]);
      return;
    }
  }
  await finishScenario(phone, member, r);
}

export async function receiveScenarioAnswer(msg, member) {
  if (!(await recordInbound(msg, { role: 'respondent' }))) return 'ignored:duplicate';
  const text = spokenText(msg);
  if (!text) {
    await reply(msg.phone, "Je n'ai pas pu lire ce message. Vous pouvez répondre par écrit ou en vocal.");
    return 'scenario_unreadable';
  }
  const r = await one('select * from relances where id=$1', [member.relance_id]);
  const step = r?.scenario?.[member.scenario_step];
  if (!r || !step) return 'ignored:no_scenario';
  let answerText = text;
  if (step.kind === 'multi') {
    const field = step.flow?.field || 'trajets';
    const ids = msg.flow && Array.isArray(msg.flow[field]) ? msg.flow[field] : null;
    const picked = ids ? ids.map((x) => step.options?.[Number(x) - 1]).filter(Boolean) : parseMulti(text, step.options || []);
    if (!picked.length) {
      await reply(msg.phone, `Répondez avec les numéros de la liste, par exemple : 1 et ${Math.min(4, (step.options || []).length)}. Ou « tout ».`);
      return 'scenario_multi_retry';
    }
    answerText = picked.join(', ');
    react(msg, '👍');
    await reply(msg.phone, `C'est noté. Vous suivez :\n${picked.map((o) => `• ${o}`).join('\n')}`);
  }
  const answers = [...(member.scenario_answers || []), { when: step.when, kind: step.kind, question: step.kind === 'followup' ? member.followup || step.text : step.text, answer: answerText }];
  if (step.kind !== 'multi') react(msg, answers.length === 1 ? '👍' : smileyFor(text));
  await query(`update members set scenario_answers=$2, experience=coalesce(experience, $3), updated_at=now() where id=$1`, [member.id, JSON.stringify(answers), step.kind === 'question' || step.kind === 'followup' ? text : null]);
  await pause(PAUSE_MS);
  await runScenario(msg.phone, { ...member, scenario_answers: answers }, r, member.scenario_step + 1);
  return 'scenario_answer';
}

async function finishScenario(phone, member, r) {
  const m = await one('select * from members where id=$1', [member.id]);
  const answers = m.scenario_answers || [];
  if (r.silent_end) {
    // Fin sur un merci : la dernière réponse est son avis sur la démo, transmis au fondateur.
    let code = m.invite_code;
    for (let i = 0; !code && i < 8; i++) { const c = newCode(); if (!(await one('select 1 from members where invite_code=$1', [c]))) code = c; }
    const report = { scenario: true, feedback: answers.filter((a) => a.kind === 'question' || a.kind === 'followup').at(-1)?.answer || null };
    await query(`update members set report=$2, invite_code=$3, state='experienced', updated_at=now() where id=$1`, [m.id, JSON.stringify(report), code]);
    await logEvent(m.id, 'R', 'scenario_done');
    notifyNewFeedback({ firstName: m.first_name, org: r.org }).catch((e) => console.error('[alerte]', e.message));
    return;
  }
  const report = await scenarioReport({ org: r.org, audience: r.audience, pain: r.pain, answers });
  report.scenario = true;
  report.quote = report.quote && answers.some((a) => norm(a.answer).includes(norm(report.quote))) ? report.quote : null;
  let code = m.invite_code;
  for (let i = 0; !code && i < 8; i++) {
    const c = newCode();
    if (!(await one('select 1 from members where invite_code=$1', [c]))) code = c;
  }
  if (r.outro) {
    // Mise en situation : retour côté marque, court, puis « On en parle ? ». Pas de question d'avis.
    await query(`update members set report=$2, invite_code=$3, state='experienced', updated_at=now() where id=$1`, [m.id, JSON.stringify(report), code]);
    await logEvent(m.id, 'R', 'scenario_done');
    const pick = (label) => (report.lemo_lines || []).find((l) => l.label.toLowerCase().startsWith(label));
    const choice = answers.filter((a) => a.kind === 'buttons' || a.kind === 'multi').at(-1);
    await reply(phone, [
      `*Fin de la simulation. Ce qu${/^[aeiouyéèêhAEIOUYÉÈ]/.test(r.org) ? '’' : 'e '}${r.org} a capté :*`,
      ...[pick('ressenti'), pick('angle')].filter(Boolean).map((l) => `*${l.label} :* ${l.text}`),
      report.quote ? `_« ${report.quote} »_` : null,
      choice ? `*Son choix :* ${choice.answer}` : null,
      '',
      r.outro,
    ].filter((x) => x !== null).join('\n'), { cta: { text: 'On en parle ?', url: `${config.publicUrl}/go/r/${code}`, footer: 'Réponse personnelle de Florio' } });
    notifyNewFeedback({ firstName: m.first_name, org: r.org }).catch((e) => console.error('[alerte]', e.message));
    return;
  }
  await query(`update members set report=$2, invite_code=$3, state='awaiting_demo_feedback', updated_at=now() where id=$1`, [m.id, JSON.stringify(report), code]);
  await logEvent(m.id, 'R', 'scenario_done');
  const lines = (report.lemo_lines || []).slice(0, 3);
  await reply(phone, [
    `*Ce que ${r.org} aurait capté*`,
    ...lines.map((l) => `*${l.label} :* ${l.text}`),
    report.quote ? `_« ${report.quote} »_` : null,
    '',
    report.account_link,
  ].filter((x) => x !== null).join('\n'));
  await pause(PAUSE_MS * 2);
  await reply(phone, `*Et vous, ${r.first_name} ?*\nVous venez de vivre ce que vivrait votre public. Qu'en pensez-vous, franchement : qu'est-ce qui vous parle, qu'est-ce qui coince ? Par écrit ou en vocal.`);
}

export async function receiveDemoFeedback(msg, member) {
  if (!(await recordInbound(msg, { role: 'respondent' }))) return 'ignored:duplicate';
  const text = spokenText(msg);
  if (!text) {
    await reply(msg.phone, "Je n'ai pas pu lire ce message. Vous pouvez répondre par écrit ou en vocal.");
    return 'scenario_unreadable';
  }
  react(msg, smileyFor(text));
  const report = { ...(typeof member.report === 'string' ? JSON.parse(member.report) : member.report || {}), feedback: text };
  await query(`update members set report=$2, blindspot=$3, state='experienced', updated_at=now() where id=$1`, [member.id, JSON.stringify(report), text]);
  await logEvent(member.id, 'R', 'scenario_feedback');
  const r = await one('select org from relances where id=$1', [member.relance_id]);
  await pause(PAUSE_MS);
  await reply(
    msg.phone,
    `Merci ${member.first_name}, c'est noté. Votre démo LEMO est terminée.\n\nPour en parler avec ${r?.org || 'votre organisation'} en tête, contactez l'équipe LEMO avec le bouton.`,
    { cta: { text: 'Contacter LEMO', url: `${config.publicUrl}/go/r/${member.invite_code}`, footer: 'Réponse personnelle, sans engagement' } },
  );
  notifyNewFeedback({ firstName: member.first_name, org: r?.org }).catch((e) => console.error('[alerte]', e.message));
  return 'scenario_feedback';
}

const spokenText = (msg) => String((msg.kind === 'audio' ? msg.transcript : msg.body) || '').trim();
const norm = (s) => String(s || '').toLowerCase().replace(/[’']/g, "'").replace(/[«»"“”.,;:!?…]/g, ' ').replace(/\s+/g, ' ').trim();

// ---------- Côté CRM : réglage du scénario avec l'IA ----------
const cleanSteps = (steps) => (Array.isArray(steps) ? steps : [])
  .map((s) => {
    const kind = ['question', 'buttons', 'followup', 'note', 'multi'].includes(s.kind) ? s.kind : 'message';
    const raw = (Array.isArray(s.options) ? s.options : String(s.options || '').split('|'));
    const options = kind === 'buttons' ? raw.map((o) => clean(o, 20)).filter(Boolean).slice(0, 3) : kind === 'multi' ? raw.map((o) => clean(o, 80)).filter(Boolean).slice(0, 10) : [];
    const flow = kind === 'multi' && s.flow?.id ? { id: clean(s.flow.id, 40), cta: clean(s.flow.cta, 20), screen: clean(s.flow.screen, 40), field: clean(s.flow.field, 40) } : undefined;
    const cta = s.cta?.text ? { text: clean(s.cta.text, 20), ...(s.cta.url ? { url: clean(s.cta.url, 500) } : {}), ...(s.cta.share ? { share: clean(s.cta.share, 800) } : {}) } : undefined;
    return { when: clean(s.when, 80), kind: (kind === 'buttons' || kind === 'multi') && !options.length ? 'question' : kind, text: clean(s.text, 1200), options, ...(flow ? { flow } : {}), ...(cta ? { cta } : {}) };
  })
  .filter((s) => s.text)
  .slice(0, 14);

// Enregistre le réglage (et éventuellement demande à l'IA de proposer, de reformuler ou d'appliquer une consigne).
export async function saveScenario(id, input) {
  const r = await one('select * from relances where id::text=$1', [id]);
  if (!r) throw new Error('Compte introuvable.');
  const f = {
    mode: input.mode === 'scenario' ? 'scenario' : 'classic',
    persona: clean(input.persona, 120) || null,
    scenario_brief: clean(input.scenario_brief, 4000) || null,
    scenario: cleanSteps(input.steps),
  };
  let note = null;
  let questions = r.scenario_questions || [];
  if (input.action === 'ai') {
    const d = await scenarioDraft({
      org: r.org, firstName: r.first_name, role: r.role, audience: r.audience, pain: r.pain,
      brief: f.scenario_brief, persona: f.persona, steps: f.scenario, instruction: clean(input.instruction, 1000),
    });
    f.persona = d.persona || f.persona;
    f.scenario = cleanSteps(d.steps);
    questions = d.questions || [];
    note = d.note;
    f.mode = 'scenario';
  }
  const ready = input.action === 'ready' ? true : input.action === 'draft' ? false : input.action === 'ai' ? false : r.scenario_ready;
  if (ready && !f.scenario.some((s) => WAITS.includes(s.kind))) throw new Error('Il faut au moins une question pour lancer le scénario.');
  await query(
    `update relances set mode=$2, persona=$3, scenario_brief=$4, scenario=$5, scenario_questions=$6, scenario_ready=$7, updated_at=now() where id=$1`,
    [r.id, f.mode, f.persona, f.scenario_brief, JSON.stringify(f.scenario), JSON.stringify(questions), ready],
  );
  return { relance: await one('select * from relances where id=$1', [r.id]), note };
}

// ---------- Assistant : toute la fiche (et le scénario) à partir de notes en vrac ----------
const FIELDS = ['org', 'first_name', 'role', 'phone', 'audience', 'pain', 'context', 'moment_question', 'campaign_title', 'campaign_subject', 'campaign_question', 'campaign_pitch'];
export async function fillRelance(notes, id = null) {
  const text = clean(notes, 6000);
  if (!text) throw new Error('Racontez-moi le compte en quelques phrases.');
  const current = id ? await one('select * from relances where id::text=$1', [id]) : null;
  if (id && !current) throw new Error('Compte introuvable.');
  const cur = current ? Object.fromEntries([...FIELDS, 'persona', 'scenario_brief'].map((k) => [k, current[k]]).filter(([, v]) => v)) : {};
  const d = await relanceFill({ notes: text, current: cur });
  const fields = Object.fromEntries(FIELDS.map((k) => [k, d[k] ?? '']));
  if (!fields.org || !fields.first_name || !fields.audience) throw new Error('Il me manque au moins l’organisation, le prénom et le public.');
  const saved = await saveRelance(fields, current?.id || null);
  const steps = cleanSteps(d.steps);
  await query(
    `update relances set mode=$2, persona=$3, scenario_brief=$4, scenario=$5, scenario_questions=$6, scenario_ready=false, updated_at=now() where id=$1`,
    [saved.id, steps.some((x) => WAITS.includes(x.kind)) ? d.mode : 'classic', clean(d.persona, 120) || null, clean(d.scenario_brief, 4000) || null, JSON.stringify(steps), JSON.stringify(d.questions || [])],
  );
  return { relance: await one('select * from relances where id=$1', [saved.id]), note: d.note, questions: d.questions || [] };
}

// ---------- Atelier : la démo construite en conversation avec l'IA ----------
export async function newDraft() {
  const code = await uniqueCode('relances');
  return one(
    `insert into relances (code, org, first_name, audience, moment_question, campaign_title, campaign_subject, campaign_question, mode, draft, chat)
     values ($1,'Nouvelle démo','','','','','','','scenario',true,$2) returning *`,
    [code, JSON.stringify([{ role: 'ai', text: 'Racontez-moi le rendez-vous : qui, quelle organisation, sa douleur, et le parcours que vous voulez lui faire vivre (messages, boutons, relances…). Vous pouvez dicter en vrac, je vous pose mes questions ensuite.' }])],
  );
}

const STUDIO_FIELDS = ['org', 'first_name', 'role', 'phone', 'audience', 'pain', 'context', 'persona'];
export async function studioTurn(id, message) {
  const text = clean(message, 6000);
  const r = await one('select * from relances where id::text=$1', [id]);
  if (!r) throw new Error('Démo introuvable.');
  if (!text) return { relance: r };
  const fiche = Object.fromEntries(STUDIO_FIELDS.map((k) => [k, r[k] || null]));
  const history = Array.isArray(r.chat) ? r.chat : [];
  const d = await relanceStudio({ fiche, steps: r.scenario || [], history, message: text });
  const up = {};
  for (const k of STUDIO_FIELDS) {
    const v = d.fiche?.[k];
    if (v === null || v === undefined || v === '') continue;
    up[k] = k === 'phone' ? String(v).replace(/[^0-9]/g, '') || null : clean(v, k === 'context' || k === 'pain' ? 3000 : 200);
  }
  const steps = d.steps ? cleanSteps(d.steps) : r.scenario || [];
  const chat = [...history, { role: 'me', text }, { role: 'ai', text: d.reply }].slice(-40);
  const cols = Object.keys(up);
  await query(
    `update relances set ${cols.map((c, i) => `${c}=$${i + 4}, `).join('')}scenario=$2, chat=$3, mode='scenario', updated_at=now() where id=$1`,
    [r.id, JSON.stringify(steps), JSON.stringify(chat), ...cols.map((c) => up[c])],
  );
  return { relance: await one('select * from relances where id=$1', [r.id]) };
}

// Valider : la démo est prête, le lien lance le parcours.
export async function validateDraft(id) {
  const r = await one('select * from relances where id::text=$1', [id]);
  if (!r) throw new Error('Démo introuvable.');
  const missing = [!r.org || r.org === 'Nouvelle démo' ? 'l’organisation' : null, !r.first_name ? 'le prénom du prospect' : null, !r.audience ? 'son public' : null].filter(Boolean);
  if (missing.length) throw new Error(`Il manque ${missing.join(', ')}. Dites-le à l’IA, puis validez.`);
  if (!(r.scenario || []).some((s) => WAITS.includes(s.kind))) throw new Error('Le parcours doit contenir au moins une question.');
  await query(`update relances set draft=false, mode='scenario', scenario_ready=true, persona=coalesce(persona, $2), updated_at=now() where id=$1`, [r.id, `l’assistant de ${r.org}`]);
  return one('select * from relances where id=$1', [r.id]);
}

// Démo générique terminée : un seul message de fin, puis plus aucune réponse (chaque message envoyé coûte).
export async function genericEnd(msg, member) {
  if (!(await recordInbound(msg, { role: 'respondent' }))) return 'ignored:duplicate';
  const text = String((msg.kind === 'audio' ? msg.transcript : msg.body) || '');
  const asksContact = CONTACT_RE.test(text);
  // Une seule fois par démo, sauf si la personne demande à être mise en contact.
  const shown = await one(`select 1 from ab_events where member_id=$1 and kind='limit_shown'
    and created_at >= coalesce((select max(created_at) from ab_events where member_id=$1 and kind='relance_start'), 'epoch') limit 1`, [member.id]);
  if (shown && !asksContact) return 'demo_finished_silent';
  await logEvent(member.id, 'R', 'limit_shown');
  await reply(
    msg.phone,
    asksContact ? `Vous pouvez joindre ${FOUNDER_CONTACT}` : 'La démo LEMO est terminée : je ne peux pas répondre aux messages ici. Vous pouvez écrire directement à Florio.',
    { cta: { text: 'Écrire à Florio', url: captainUrl() } },
  );
  return 'demo_finished';
}

// Les deux choix de fin de la démo générique (plus de campagne).
const CHOICES = { gen_captain: /capitaine|team|contacter|recontact/i, gen_invite: /inviter|testeur|personnes/i };
export function genericChoiceOf(msg) {
  if (msg.buttonId && CHOICES[msg.buttonId]) return msg.buttonId;
  const t = String(msg.body || '').trim();
  return t.length <= 25 ? Object.keys(CHOICES).find((k) => CHOICES[k].test(t)) || null : null;
}
export async function staleChoice(msg) {
  if (!(await recordInbound(msg, { role: 'respondent' }))) return 'ignored:duplicate';
  await reply(msg.phone, `Cette démo n'est plus active. Pour la refaire : ${config.publicUrl}`);
  return 'generic_stale';
}
export async function genericChoice(msg, member, choice) {
  if (!(await recordInbound(msg, { role: 'respondent' }))) return 'ignored:duplicate';
  await logEvent(member.id, 'R', choice);
  if (choice === 'gen_captain') {
    await query('update members set wants_contact_at=coalesce(wants_contact_at, now()), updated_at=now() where id=$1', [member.id]);
    await reply(msg.phone, 'Merci 🙂\nUn membre de la team LEMO va prendre contact avec vous.');
    notifyContactRequest({ firstName: member.first_name }).catch((e) => console.error('[alerte]', e.message));
    return 'generic_captain';
  }
  if (choice === 'gen_invite') {
    const { n } = await one('select count(*)::int as n from members where invited_by=$1', [member.id]);
    const rel = await one('select code, org, generic from relances where id=$1', [member.relance_id]);
    if (await isTeam(member.phone)) {
      await reply(msg.phone, `Voici votre lien personnel, sans limite d’invitations :\n${shareLink(member.invite_code, rel)}\n\nTouchez le bouton, choisissez les personnes et ajoutez votre petit mot.`,
        { cta: { text: 'Partager le lien', url: `https://wa.me/?text=${encodeURIComponent(genericShareText(member.invite_code, rel))}` } });
      return 'generic_invite';
    }
    const left = Math.max(0, (member.invites_total || GENERIC_INVITES) - n);
    if (!left) {
      await reply(msg.phone, 'Vos 3 invitations ont toutes été utilisées. Merci de faire connaître LEMO !');
      return 'generic_invite_full';
    }
    await reply(
      msg.phone,
      `Voici votre lien personnel, valable pour ${left} personne${left > 1 ? 's' : ''} :\n${shareLink(member.invite_code, rel)}\n\nTouchez le bouton, choisissez-les et ajoutez votre petit mot.`,
      { cta: { text: 'Partager le lien', url: `https://wa.me/?text=${encodeURIComponent(genericShareText(member.invite_code, rel))}`, footer: `${left} invitation${left > 1 ? 's' : ''} restante${left > 1 ? 's' : ''}` } },
    );
    return 'generic_invite';
  }
  return 'ignored:unknown_choice';
}

// Mesure d'un lien de démo sur une période : visites (robots d'aperçu exclus), bouton touché, arrivée sur WhatsApp, démos terminées.
// sources : codes d'invitation à compter ('' = lien principal, sans invitant). Sans sources : tout le lien.
export async function linkStats(code, days = 7, sources = null) {
  const src = sources ? sources.map((x) => String(x || '').toUpperCase()) : null;
  return one(`select
      count(*) filter (where e.kind='view')::int as views,
      count(*) filter (where e.kind='view' and e.device='mobile')::int as mobile,
      count(*) filter (where e.kind='continue')::int as continues,
      count(*) filter (where e.kind='start')::int as starts,
      (select count(*)::int from members m left join members i on i.id=m.invited_by where m.relance_id=r.id and m.state='experienced' and m.updated_at > now() - make_interval(days => $2)
        and ($3::text[] is null or coalesce(i.invite_code, '') = any($3::text[]))) as done
    from relances r left join relance_events e on e.relance_id=r.id and e.created_at > now() - make_interval(days => $2)
      and ($3::text[] is null or coalesce(e.source, '') = any($3::text[]))
    where r.code=$1 group by r.id`, [code, days, src]);
}
