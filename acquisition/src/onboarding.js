// Outil d'acquisition : accueil des early adopters arrivés par le lien d'invitation (circuit « prospection »).
// « Hey LEMO, c'est Florio ! » -> présentation -> secteur (3 boutons) -> moment marquant adapté au secteur
// -> relance angle mort -> synthèse « Vu par LEMO » face à une enquête à J+4 -> fin (test A/B).
// Tous les messages sont au vouvoiement. Le circuit « relance » (comptes préparés par le fondateur) est dans relances.js.
import crypto from 'node:crypto';
import { config } from './config.js';
import { query, one } from './db.js';
import { reply, recordInbound, phoneHash, keepTyping, react, smileyFor } from './conversation.js';
import { notifyNewFeedback } from './notify.js';
import { sendEnding } from './campaigns.js';
import { relanceEnding } from './relances.js';
import { blindSpotQuestion, demoAnswerKind, experienceReport, genericProbe, cleanReview } from './llm.js';

export const INVITES_PER_MEMBER = 5;
const PAUSE_MS = Number(process.env.ONBOARDING_PAUSE_MS ?? 900); // rythme entre les messages, comme une vraie conversation
const pause = (ms) => { keepTyping(); return new Promise((r) => setTimeout(r, ms)); }; // les « … » restent affichés entre deux messages

export const HEY_RE = /^\s*hey\s+lemo\b/i;
const spoken = (msg) => (msg.kind === 'audio' ? msg.transcript : msg.body)?.trim();

// Prénom depuis le message prérempli (« Hey LEMO, c'est Florio ! »), sinon nom du profil WhatsApp.
export function firstNameFrom(text, profileName) {
  const m = (text || '').match(/c['’]?\s*est\s+([\p{L}][\p{L}'’\- ]{0,29})/iu);
  const raw = (m?.[1] || profileName || '').trim().split(/\s+/)[0] || '';
  const clean = raw.replace(/[^\p{L}'’-]/gu, '').slice(0, 30);
  return clean ? clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase() : null;
}

const INVITE_RE = /\(invitation\s+([A-Z0-9]{6})\)/i;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sans 0/O ni 1/I
const newInviteCode = () => Array.from(crypto.randomBytes(6), (b) => CODE_CHARS[b % CODE_CHARS.length]).join('');

export async function welcome(msg) {
  if (!(await recordInbound(msg, { role: 'unknown' }))) return 'ignored:duplicate';
  const name = firstNameFrom(msg.body, msg.profileName);
  const hash = phoneHash(msg.phone);
  // Arrivé par le lien personnel d'un membre ? (dans la limite de ses invitations)
  const code = msg.body?.match(INVITE_RE)?.[1]?.toUpperCase();
  const inviter = code
    ? await one(
        `select m.id from members m where m.invite_code=$1 and m.phone_hash<>$2
         and (select count(*) from members x where x.invited_by=m.id) < m.invites_total`,
        [code, hash],
      )
    : null;
  await query(
    `insert into members (phone_hash, phone, first_name, invites_total, invited_by, state) values ($1,$2,$3,$4,$5,'awaiting_sector')
     on conflict (phone_hash) do update set phone=excluded.phone, first_name=coalesce(excluded.first_name, members.first_name),
       invited_by=coalesce(members.invited_by, excluded.invited_by), invites_total=excluded.invites_total, opted_out_at=null, track='prospection', relance_id=null, sector=null, state='awaiting_sector', updated_at=now()`,
    [hash, msg.phone, name, INVITES_PER_MEMBER, inviter?.id || null],
  );
  await query('delete from opt_outs where phone_hash=$1', [hash]); // « Hey LEMO » après un STOP = nouveau consentement
  const lines = [
    `Bonjour${name ? ` ${name}` : ''}. Je suis LEMO, le moteur d'analyse émotionnelle en temps réel : avant, pendant et après chaque expérience.`,
    `LEMO est en accès sur invitation uniquement. Vous disposez de ${INVITES_PER_MEMBER} invitations, débloquées après votre première expérience.`,
    "Le plus simple pour comprendre, c'est d'essayer. Vos réponses restent confidentielles. Seul Florio, le fondateur, pourra vous recontacter. Écrivez STOP à tout moment pour tout arrêter.",
  ];
  for (const [i, line] of lines.entries()) {
    if (i) await pause(PAUSE_MS);
    await reply(msg.phone, line);
  }
  await pause(PAUSE_MS);
  await reply(msg.phone, SECTOR_PROMPT, { buttons: SECTORS.map((x) => ({ id: `sector_${x.id}`, title: x.title })) });
  return 'onboarding_welcome';
}

// Secteur : un seul choix en une touche, qui adapte la question du moment marquant.
export const SECTOR_PROMPT = 'Pour que la démo vous parle, vous l’imaginez plutôt pour :';
export const SECTORS = [
  { id: 'client', title: 'Expérience client', re: /client|achat|produit|magasin|restau|h[ôo]tel/i,
    question: 'Pouvez-vous me décrire un moment marquant vécu récemment en tant que client : un achat, un repas, un service, un rendez-vous ? Par écrit ou en vocal.' },
  { id: 'collaborateurs', title: 'Collaborateurs', re: /collab|[ée]quipe|salari|rh\b|management/i,
    question: 'Pouvez-vous me décrire un moment marquant de votre journée de travail : une réunion, un échange avec un collègue, une situation sur le terrain ? Par écrit ou en vocal.' },
  { id: 'direction', title: 'Comité de direction', re: /comit[ée]|direction|codir|comex|board|conseil/i,
    question: 'Pensez à votre dernière réunion de direction ou de conseil : pouvez-vous me décrire le moment qui vous a le plus marqué ? Par écrit ou en vocal.' },
];
export const GENERIC_QUESTION = 'Pouvez-vous me décrire un moment marquant de votre journée ? Par écrit ou en vocal.';
const words0 = (t) => String(t || '').split(/\s+/).filter(Boolean).length;

export async function receiveSector(msg, member) {
  const text = spoken(msg) || '';
  const chosen = SECTORS.find((x) => msg.buttonId === `sector_${x.id}`) || (words0(text) <= 6 ? SECTORS.find((x) => x.re.test(text)) : null);
  if (!chosen && words0(text) > 6) {
    // La personne raconte directement un moment : on le prend tel quel.
    await query(`update members set sector='autre', state='awaiting_experience', updated_at=now() where id=$1`, [member.id]);
    return receiveExperience(msg, { ...member, sector: 'autre' });
  }
  if (!(await recordInbound(msg, { role: 'respondent' }))) return 'ignored:duplicate';
  if (!chosen) {
    await reply(msg.phone, SECTOR_PROMPT, { buttons: SECTORS.map((x) => ({ id: `sector_${x.id}`, title: x.title })) });
    return 'onboarding_sector_again';
  }
  await query(`update members set sector=$2, state='awaiting_experience', updated_at=now() where id=$1`, [member.id, chosen.id]);
  await reply(msg.phone, chosen.question);
  return 'onboarding_sector';
}

// Membre au milieu du parcours (événement marquant ou relance) ?
export async function inProgress(phone) {
  return one(`select * from members where phone_hash=$1 and opted_out_at is null and state in ('awaiting_sector','awaiting_experience','awaiting_blindspot','awaiting_campaign_topic','in_scenario','awaiting_demo_feedback')`, [phoneHash(phone)]);
}

export async function memberByPhone(phone) {
  return one(`select * from members where phone_hash=$1 and opted_out_at is null`, [phoneHash(phone)]);
}

// STOP : plus aucun contact (le bouton « Écrire » du CRM disparaît), réponses et échanges effacés.
export async function optOutMember(phoneHashValue) {
  const m = await one(
    `update members set opted_out_at=now(), phone=null, experience=null, followup=null, blindspot=null, report=null, card_token=null, projection=null, lead=null, updated_at=now()
     where phone_hash=$1 returning id`,
    [phoneHashValue],
  );
  if (m) await query(`delete from messages where phone_hash=$1 and session_id is null`, [phoneHashValue]);
  return Boolean(m);
}

// Étape 1 : l'événement marquant -> relance sur un angle mort.
export async function receiveExperience(msg, member) {
  if (!(await recordInbound(msg, { role: 'respondent' }))) return 'ignored:duplicate';
  const fb = member.relance_id ? await one(`select * from relances where id=$1 and mode='guided' and feedback_mode`, [member.relance_id]) : null;
  if (fb) return productFeedback(msg, member, fb);
  const text = spoken(msg);
  if (!text) {
    await reply(msg.phone, "Je n'ai pas pu lire ce message. Racontez-moi ce moment par écrit ou en vocal.");
    return 'onboarding_unreadable';
  }
  const relance = member.relance_id ? await one('select * from relances where id=$1', [member.relance_id]) : null;
  const guide = guideOf(relance);
  // « Réponse rapide » : la réponse type du compte, puis la synthèse directement (pas de relance).
  if (guide?.quick && (msg.buttonId === 'quick_answer' || /^r[ée]ponse rapide$/i.test(text))) {
    await query(`update members set experience=$2, followup=null, state='awaiting_blindspot', updated_at=now() where id=$1`, [member.id, guide.quick]);
    await reply(msg.phone, `Voici une réponse type, comme si vous l’aviez envoyée :\n\n_« ${guide.quick} »_`);
    await pause(PAUSE_MS);
    return completeDemo(msg, { ...member, experience: guide.quick, followup: null }, '', relance, { skipped: true });
  }
  if (guide && (await offDemo(msg, text, relance.moment_question))) return 'onboarding_off_demo';
  // Mode avis : pas de relance, l'avis est mis au propre tout de suite.
  if (guide?.review) {
    react(msg, '👍');
    await query(`update members set experience=$2, followup=null, state='awaiting_blindspot', updated_at=now() where id=$1`, [member.id, text]);
    return completeDemo(msg, { ...member, experience: text, followup: null }, '', relance, { skipped: true });
  }
  react(msg, '👍'); // premier récit : un pouce
  if (guide) {
    // Démo générique : pas de relance si le récit couvre déjà l'objectif du patron ; sinon, une dernière question annoncée.
    const probe = await genericProbe({ experience: text, objective: guide.objective }).catch(() => ({ covers_objective: false, bridge: '' }));
    if (probe.covers_objective) {
      await query(`update members set experience=$2, followup=null, state='awaiting_blindspot', updated_at=now() where id=$1`, [member.id, text]);
      await reply(msg.phone, "Merci, j'ai tout ce qu'il me faut.");
      await pause(PAUSE_MS);
      return completeDemo(msg, { ...member, experience: text, followup: null }, '', relance, { skipped: true });
    }
    const bridge = String(probe.bridge || '').replace(/\s*\?+\s*$/, '.').trim();
    const followup = `${bridge ? `${bridge} ` : ''}Une dernière question : ${guide.lastQuestion.charAt(0).toLowerCase()}${guide.lastQuestion.slice(1)}`;
    await query(`update members set experience=$2, followup=$3, state='awaiting_blindspot', extra_probe=false, updated_at=now() where id=$1`, [member.id, text, followup]);
    await reply(msg.phone, `Merci ! Il me manque quelques détails pour que vous viviez pleinement la démo.\n\n${followup}\n\n${VOICE_TIP}`);
    return 'onboarding_experience';
  }
  const { question } = await blindSpotQuestion({
    experience: text, firstName: member.first_name, register: 'vous', account: relance?.pain && !relance.generic ? relance : null,
  });
  await query(`update members set experience=$2, followup=$3, state='awaiting_blindspot', extra_probe=false, updated_at=now() where id=$1`, [member.id, text, question]);
  await reply(msg.phone, question);
  return 'onboarding_experience';
}

async function productFeedback(msg, member, relance) {
  const products = Array.isArray(relance.products) ? relance.products : [];
  if (products.some((p) => p.family)) return familyFeedback(msg, member, relance, products);
  const answers = Array.isArray(member.scenario_answers) ? member.scenario_answers : [];
  const chosen = products.find((p) => p.id === msg.buttonId);
  if (chosen) {
    // Le produit choisi range tous les retours encore sans produit. Pas de message en retour.
    const next = answers.map((a) => (a.product ? a : { ...a, product: chosen.title }));
    await query(`update members set scenario_answers=$2, updated_at=now() where id=$1`, [member.id, JSON.stringify(next)]);
    if (relance.choice_ack) await reply(msg.phone, relance.choice_ack.replace('{produit}', chosen.title));
    return 'feedback_product';
  }
  const content = feedbackContent(msg);
  answers.push({ when: new Date().toISOString(), answer: content, product: null });
  await query(`update members set scenario_answers=$2, updated_at=now() where id=$1`, [member.id, JSON.stringify(answers)]);
  if (!products.length) return 'feedback_saved';
  // Accusé de réception : le champ « outro » de la relance s'il est rempli (ex. rappel « nous ne répondons pas ici »).
  await reply(msg.phone, relance.outro || 'Merci, votre retour a bien été reçu ! 🙂\nMerci de confirmer quel produit vous utilisez.', { list: { button: relance.list_button || 'Choisir le produit', rows: products } });
  return 'feedback_saved';
}
const feedbackContent = (msg) => spoken(msg) || (msg.kind === 'other' ? (msg.body && !/^\[?(image|photo)/i.test(msg.body) ? `(photo) ${msg.body}` : '(photo ou fichier)') : msg.body) || '(message)';

// ---------- Retours produits en deux étapes : famille puis produit (listes WhatsApp de 10 lignes au plus) ----------
// Les messages reçus pendant feedback_wait_s secondes de silence forment un seul retour. Sans choix sous 10 minutes,
// le retour est enregistré « À classer », sans relance. Une seconde = FEEDBACK_SECOND_MS ms (accéléré dans les tests).
const secondMs = () => Number(process.env.FEEDBACK_SECOND_MS ?? 1000);
const fbTimers = new Map(); // member.id -> timer
const families = (products) => [...new Set(products.map((p) => p.family).filter(Boolean))];
const famItems = (products, fam) => products.filter((p) => p.family === fam);
function schedule(memberId, ms, fn) {
  clearTimeout(fbTimers.get(memberId));
  if (ms <= 0) return fn();
  fbTimers.set(memberId, setTimeout(() => { fbTimers.delete(memberId); fn().catch((e) => console.error('[retours produits]', e.message)); }, ms));
}
async function familyFeedback(msg, member, relance, products) {
  const fams = families(products);
  const id = msg.buttonId || '';
  const fresh = await one('select fb_batch, scenario_answers, phone from members where id=$1', [member.id]);
  const batch = fresh.fb_batch || null;
  // Réponse du formulaire WhatsApp (Flow) : le produit choisi dans le menu déroulant.
  if (id === 'nfm_reply') {
    if (!batch?.list_sent_at) return 'feedback_choice_ignored';
    const prod = products.find((p) => p.id === msg.flow?.produit);
    if (!prod) return 'feedback_choice_ignored';
    await saveBatch(member.id, batch, prod.family || null, prod.title);
    await reply(msg.phone, `Merci, votre retour est bien enregistré pour ${prod.title}.`);
    return 'feedback_product';
  }
  // Choix de la famille, de la page suivante, ou du produit (seulement s'il y a un retour en attente).
  if (/^(fam|more|p)_\d/.test(id)) {
    if (!batch?.list_sent_at) return 'feedback_choice_ignored';
    if (id.startsWith('fam_') || id.startsWith('more_')) {
      const fam = fams[Number(id.split('_')[1]) - 1];
      if (!fam) return 'feedback_choice_ignored';
      await query('update members set fb_batch=$2 where id=$1', [member.id, JSON.stringify({ ...batch, family: fam })]);
      const items = famItems(products, fam);
      const fi = fams.indexOf(fam) + 1;
      const rows = items.map((p, k) => ({ id: `p_${fi}_${k + 1}`, title: p.title, ...(p.description ? { description: p.description } : {}) }));
      if (id.startsWith('more_')) {
        await reply(msg.phone, `Les autres ${fam.toLowerCase()} :`, { list: { button: 'Choisir le produit', rows: rows.slice(9) } });
      } else if (rows.length > 10) {
        await reply(msg.phone, `Quel produit, parmi les ${fam.toLowerCase()} ?`, { list: { button: 'Choisir le produit', rows: [...rows.slice(0, 9), { id: `more_${fi}`, title: `Autres ${fam.toLowerCase()}…`.slice(0, 24), description: `${rows.length - 9} autres produits` }] } });
      } else {
        await reply(msg.phone, `Quel produit, parmi les ${fam.toLowerCase()} ?`, { list: { button: 'Choisir le produit', rows } });
      }
      return 'feedback_family';
    }
    const [, fi, pi] = id.split('_').map(Number);
    const fam = fams[fi - 1];
    const prod = fam ? famItems(products, fam)[pi - 1] : null;
    if (!prod) return 'feedback_choice_ignored';
    await saveBatch(member.id, batch, fam, prod.title);
    await reply(msg.phone, `Merci, votre retour est bien enregistré pour ${prod.title}.`);
    return 'feedback_product';
  }
  // Un message (texte, vocal, photo) : il rejoint le retour en cours, et l'attente repart de zéro.
  const now = new Date().toISOString();
  const next = { started: batch?.started || now, last: now, items: [...(batch?.items || []), feedbackContent(msg)], family: null, list_sent_at: null };
  await query('update members set fb_batch=$2 where id=$1', [member.id, JSON.stringify(next)]);
  schedule(member.id, (relance.feedback_wait_s || 0) * secondMs(), () => sendFamilyList(member.id, msg.phone, relance, products, now));
  return 'feedback_saved';
}
async function sendFamilyList(memberId, phone, relance, products, last) {
  const m = await one('select fb_batch from members where id=$1', [memberId]);
  const batch = m?.fb_batch;
  if (!batch || batch.last !== last || batch.list_sent_at) return; // un message plus récent a relancé l'attente
  const sent = new Date().toISOString();
  await query('update members set fb_batch=$2 where id=$1', [memberId, JSON.stringify({ ...batch, list_sent_at: sent })]);
  const fams = families(products);
  if (relance.flow_id) {
    // Formulaire WhatsApp : un seul écran, menu déroulant de tous les produits, un seul choix.
    await reply(phone, relance.outro || 'Merci ! De quel produit parlez-vous ?', { flow: { id: relance.flow_id, cta: 'Choisir le produit', screen: relance.flow_screen || 'PRODUIT', token: `${relance.code}:${memberId}` } });
  } else {
    await reply(phone, relance.outro || 'Merci ! De quel produit parlez-vous ? Choisissez d’abord la famille.', {
      list: { button: 'Choisir la famille', rows: fams.map((f, k) => ({ id: `fam_${k + 1}`, title: f, description: `${famItems(products, f).length} produits` })) },
    });
  }
  // Sans choix sous 10 minutes : enregistré « À classer », sans relance.
  schedule(memberId, 600 * secondMs(), async () => {
    const cur = (await one('select fb_batch from members where id=$1', [memberId]))?.fb_batch;
    if (cur && cur.list_sent_at === sent) await saveBatch(memberId, cur, cur.family || null, 'À classer');
  });
}
async function saveBatch(memberId, batch, family, product) {
  clearTimeout(fbTimers.get(memberId));
  fbTimers.delete(memberId);
  const m = await one('select scenario_answers from members where id=$1', [memberId]);
  const answers = Array.isArray(m?.scenario_answers) ? m.scenario_answers : [];
  answers.push({ when: batch.started, answer: (batch.items || []).join('\n'), family, product });
  await query('update members set scenario_answers=$2, fb_batch=null, updated_at=now() where id=$1', [memberId, JSON.stringify(answers)]);
}

// La citation affichée doit exister mot pour mot dans ce que la personne a dit.
const norm = (s) => String(s || '').toLowerCase().replace(/[’']/g, "'").replace(/[«»"“”.,;:!?…]/g, ' ').replace(/\s+/g, ' ').trim();
export function verifiedQuote(quote, ...sources) {
  const q = norm(quote);
  return q.length >= 8 && sources.some((s) => norm(s).includes(q)) ? String(quote).trim().replace(/^[«"“\s]+|[»"”\s]+$/g, '') : null;
}

// Démo générique : la dernière question (retour de Louis-Christophe) et l'objectif d'enquête du patron.
export const GENERIC_ORDER_QUESTION = 'Avez-vous commandé tout ce qui vous faisait envie ce jour-là ?';
export const GENERIC_OBJECTIVE = "Le patron du restaurant veut comprendre comment ses clients vivent leur repas : ce qui les fait revenir, et ce qui les fait commander davantage ou renoncer (dessert, boisson, plat).";
// Démo générique : demande de contact -> les coordonnées de Florio ; message hors sujet -> rappel que c'est une démo.
// Dans les deux cas, la question en cours est reposée. Renvoie true si le message a été traité ici.
export const FOUNDER_CONTACT = 'Florio, de la team LEMO :\nflorio@lemohq.com\n+33 6 85 53 17 39';
async function offDemo(msg, text, question) {
  const { kind } = await demoAnswerKind({ question: question || '', answer: text }).catch(() => ({ kind: 'answer' }));
  if (kind === 'answer') return false;
  const again = question ? `\n\nPour continuer la démo : ${question}` : '';
  await reply(msg.phone, kind === 'contact'
    ? `Vous pouvez joindre ${FOUNDER_CONTACT}${again}`
    : `Je suis en mode démo : je ne peux pas répondre à cette demande ici.${again}`);
  return true;
}

// Démo générique : si les deux réponses sont trop courtes, LEMO analyse cette situation type plutôt que de relancer encore.
const GENERIC_EXAMPLE = "Samedi soir, table réservée à 20 h. Vingt minutes d'attente debout, sans un mot. Puis le serveur s'excuse, offre l'apéritif, et le plat est excellent. On a renoncé au dessert, on avait déjà trop attendu. Je reviendrai pour la cuisine, mais l'accueil m'a refroidi.";
// Parcours guidé : la démo générique (restaurant) ou une relance « guidée » préparée pour un compte, même structure.
export function guideOf(r) {
  if (!r) return null;
  if (r.generic) return { objective: GENERIC_OBJECTIVE, lastQuestion: GENERIC_ORDER_QUESTION, example: GENERIC_EXAMPLE, recipient: 'le restaurateur', outro: null };
  if (r.mode !== 'guided') return null;
  return {
    objective: r.objective || `${r.org} veut comprendre comment son public vit l'expérience, et ce qu'il faudrait garder ou corriger.`,
    lastQuestion: r.last_question || 'Qu’est-ce qui aurait rendu ce moment parfait pour vous ?',
    example: r.example_story || null,
    recipient: r.org,
    outro: r.outro || null,
    quick: r.quick_answer || null,
    review: Boolean(r.review_mode),
    cta: r.cta_url || r.review_mode ? { text: r.cta_text || 'Merci ! Si vous le souhaitez, partagez votre expérience : cela ne prend que 30 secondes.', label: String(r.cta_label || 'Donner mon avis').slice(0, 20), url: r.cta_url || `${config.publicUrl}/avis-demo`, echo: Boolean(r.cta_echo) } : null,
  };
}
const VOICE_TIP = '_Conseil : le vocal est le plus simple et le plus rapide._';

// En dessous, le récit est trop maigre pour une analyse honnête : LEMO le dit et analyse un exemple.
export const THIN_WORDS = 25;
const words = (t) => String(t || '').split(/\s+/).filter(Boolean).length;

// Étape 2 : la réponse à la relance -> synthèse « Vu par LEMO » / « Enquête à J+4 » / « La différence »,
// puis le dernier message du test A/B (src/campaigns.js).
export async function receiveBlindspot(msg, member) {
  if (!(await recordInbound(msg, { role: 'respondent' }))) return 'ignored:duplicate';
  const answer = spoken(msg);
  if (!answer) {
    await reply(msg.phone, "Je n'ai pas pu lire ce message. Vous pouvez me répondre par écrit ou en vocal.");
    return 'onboarding_unreadable';
  }
  const relance = member.relance_id ? await one('select * from relances where id=$1', [member.relance_id]) : null;
  if (guideOf(relance) && (await offDemo(msg, answer, member.followup))) return 'onboarding_off_demo';
  react(msg, smileyFor(answer)); // réponse à la relance : un sourire (ou une réaction d'écoute)
  return completeDemo(msg, member, answer, relance);
}

// Synthèse et fin de démo (après la réponse à la relance, ou directement si le premier récit suffit).
async function completeDemo(msg, member, answer, relance, { skipped = false } = {}) {
  const guide = guideOf(relance);
  let thin = !skipped && words(member.experience) + words(answer) < THIN_WORDS;
  // Côté client d'abord : le bouton de fin (ex. avis Google), proposé à tout le monde, avec en option son propre message à copier.
  if (guide?.cta) {
    const own = [member.experience, answer].filter(Boolean).join(' ').trim();
    let url = guide.cta.url;
    if (guide.review && own) {
      // Mode avis : un seul message, le bouton copie l'avis mis au propre et ouvre Google.
      const review = (await cleanReview({ text: own }).catch(() => null))?.review?.trim() || own;
      const token = crypto.randomBytes(9).toString('base64url');
      await query('update members set review_text=$2, review_token=$3 where id=$1', [member.id, review, token]);
      await reply(msg.phone, 'Votre avis est prêt. Touchez le bouton : il est copié et la page Google du magasin s’ouvre. Choisissez vos étoiles, collez, publiez.', { cta: { text: 'Publier mon avis', url: `${config.publicUrl}/avis/${token}` } });
      await pause(PAUSE_MS * 2);
    } else if (guide.cta.echo && !thin && own) {
      // L'avis mis au propre (ses mots, rien de changé sur le fond), puis un bouton qui le copie et ouvre la page Google.
      const review = (await cleanReview({ text: own }).catch(() => null))?.review?.trim() || own;
      const token = crypto.randomBytes(9).toString('base64url');
      await query('update members set review_text=$2, review_token=$3 where id=$1', [member.id, review, token]);
      url = `${config.publicUrl}/avis/${token}`;
      await reply(msg.phone, 'Voici votre avis, mis au propre : ce sont vos mots, rien n’a changé sur le fond.');
      await pause(PAUSE_MS);
      await reply(msg.phone, review);
      await pause(PAUSE_MS);
    }
    if (!guide.review) {
      await reply(msg.phone, guide.cta.text, { cta: { text: guide.cta.label, url } });
      await pause(PAUSE_MS * 2);
    }
  }
  const report = await experienceReport({ experience: member.experience, followup: member.followup || '', answer, firstName: member.first_name, thin, sector: member.sector, relance: guide ? null : relance, fixedExample: guide?.example || null, objective: guide?.objective || null });
  if (thin && guide?.example) report.example = guide.example;
  if (guide) { report.compact = true; report.recipient = guide.recipient; }
  report.thin = thin && Boolean(report.example);
  if (relance?.pain && report.account_link) report.account_org = relance.org;
  else report.account_link = null;
  report.quote = report.thin ? null : verifiedQuote(report.quote, member.experience, answer);
  let code = member.invite_code;
  for (let i = 0; !code && i < 5; i++) {
    const candidate = newInviteCode();
    if (!(await one('select 1 from members where invite_code=$1', [candidate]))) code = candidate;
  }
  await query(`update members set blindspot=$2, report=$3, invite_code=$4, state='experienced', updated_at=now() where id=$1`, [member.id, answer, JSON.stringify(report), code]);

  if (report.thin) {
    await reply(msg.phone, guide
      ? `Merci ! Pour vous montrer ce que LEMO capte, prenons une situation type :\n\n_« ${report.example} »_`
      : `J'ai très peu d'informations sur votre moment. Pour vous montrer ce que LEMO capte, prenons un exemple :\n\n_« ${report.example} »_`);
    await pause(PAUSE_MS);
  }
  await reply(msg.phone, synthesisMessage(report));
  await pause(PAUSE_MS * 2);
  if (member.track === 'relance') await relanceEnding({ ...member, invite_code: code }, msg.phone); // campagne préparée pour son public
  else await sendEnding(member, msg.phone, code); // test A/B : A = envoyer l'invitation, B = créer sa campagne
  const inviter = member.invited_by ? await one('select first_name from members where id=$1', [member.invited_by]) : null;
  notifyNewFeedback({ firstName: member.first_name, inviter: inviter?.first_name, org: relance?.org }).catch((e) => console.error('[alerte]', e.message));
  return 'onboarding_report';
}

// Synthèse lue sur WhatsApp : ce que LEMO a capté à chaud, ce qu'une enquête à J+4 en aurait gardé,
// et la différence (s'exprimer à chaud, avec l'outil du quotidien, pour pouvoir agir le jour même).
export function synthesisMessage(r) {
  const comment = String(r.survey_comment || '').replace(/^[«"\s]+|[»"\s]+$/g, '');
  const lines = (r.lemo_lines || []).filter((l) => !/^d[ée]tail/i.test(l.label)).slice(0, 3);
  if (r.compact) {
    // Démo générique : court et percutant.
    return [
      [`_Voici un petit extrait de ce que pourrait recevoir ${r.recipient || 'le restaurateur'} :_`, '*Vu par LEMO, à chaud*', ...lines.map((l) => `*${l.label} :* ${l.text}`), r.quote ? `_« ${r.quote} »_` : null].filter(Boolean).join('\n'),
      `*Réponse probable à une enquête à J+4 :* *${r.survey_score}/10*, « ${comment} »`,
      "*La différence :* à chaud, vous avez donné le détail qui fait basculer une expérience. À J+4, il ne reste qu'une note, sans explication, trop tard pour agir.",
    ].join('\n\n');
  }
  return [
    r.business_context ? `_Votre moment est personnel. Transposons-le ${r.business_context}, là où une entreprise vend l'expérience._` : null,
    ['*Vu par LEMO, à chaud*', ...lines.map((l) => `*${l.label} :* ${l.text}`), r.quote ? `_« ${r.quote} »_` : null].filter(Boolean).join('\n'),
    r.account_link && r.account_org ? [`*Et pour ${r.account_org}*`, r.account_link].join('\n') : null,
    [
      '*Réponse probable à une enquête de satisfaction, à J+4*',
      `Il aurait fallu retrouver le mail, ouvrir le lien, vous souvenir et remplir le questionnaire. Réponse type : *${r.survey_score}/10*, « ${comment} ». ${r.survey_lost || ''}`.trim(),
    ].join('\n'),
    [
      '*La différence*',
      "Vous avez raconté ce moment à chaud, en deux messages, sur WhatsApp, l'outil que vous utilisez déjà tous les jours. Une équipe peut donc ajuster ou réagir le jour même. Une enquête à J+4 arrive après l'oubli : la mémoire ne garde que le moment le plus fort et la fin, le reste se lisse en une note, trop tard pour décider.",
    ].join('\n'),
  ].filter(Boolean).join('\n\n');
}

