// Test A/B de la fin de parcours early adopter, et mini-campagnes (variante B).
//   A : « Envoyer l'invitation » : 5 invitations à transférer (message prêt).
//   B : « Créer ma campagne » : le dirigeant donne un sujet, LEMO rédige la question et le message à transférer,
//       jusqu'à 5 personnes répondent à chaud sur WhatsApp, et leurs retours arrivent au dirigeant (sans leur numéro).
// Répartition 50/50, un parcours sur deux. Chaque étape est journalisée dans ab_events pour le CRM.
import crypto from 'node:crypto';
import { config } from './config.js';
import { query, one } from './db.js';
import { reply, recordInbound, phoneHash, keepTyping, react, smileyFor } from './conversation.js';
import { blindSpotQuestion, campaignDraft, campaignResponseAnalysis } from './llm.js';
import { verifiedQuote } from './onboarding.js';
import { GENERIC_CAMPAIGN_CAP } from './relances.js';

const PAUSE_MS = Number(process.env.ONBOARDING_PAUSE_MS ?? 900);
const pause = (ms) => { keepTyping(); return new Promise((r) => setTimeout(r, ms)); }; // les « … » restent affichés entre deux messages
const spoken = (msg) => (msg.kind === 'audio' ? msg.transcript : msg.body)?.trim();
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from(crypto.randomBytes(6), (b) => CODE_CHARS[b % CODE_CHARS.length]).join('');

const T = (_c, _tu, vous) => vous; // LEMO vouvoie toujours

export const CAMPAIGN_RE = /\(campagne\s+([A-Z0-9]{6})\)/i;
export const START_RE = /^\s*cr[ée]er\s+(ma\s+)?campagne/i;

// Les campagnes d'un compte en relance sont comptées à part (« R »), hors test A/B.
export const trackVariant = (row) => (row?.track === 'relance' ? 'R' : 'B');

export async function logEvent(memberId, variant, kind) {
  await query('insert into ab_events (member_id, variant, kind) values ($1,$2,$3)', [memberId, variant, kind]).catch((e) => console.error('[ab]', e.message));
}

export async function pickVariant() {
  // Test A/B arrêté : toute la prospection reçoit l'option B (« Créer ma campagne »). Le code de A reste en sommeil.
  const forced = String(process.env.AB_FORCE || '').toUpperCase();
  return forced === 'A' ? 'A' : 'B';
}

// ---------- Dernier message du parcours, selon la variante ----------
export async function sendEnding(member, phone, inviteCode) {
  const variant = await pickVariant();
  await query('update members set variant=$2 where id=$1', [member.id, variant]);
  const name = member.first_name ? ` ${member.first_name}` : '';
  const total = member.invites_total;
  if (variant === 'A') {
    await reply(
      phone,
      `Merci${name}. Vos ${total} invitations sont débloquées.\n\nFaites vivre LEMO à ${total} personnes de votre choix : touchez le bouton, choisissez un contact, le message est prêt.`,
      { cta: { text: "Envoyer l'invitation", url: `${config.publicUrl}/go/i/${inviteCode}`, footer: `${total} invitations · lien personnel` } },
    );
  } else {
    await reply(
      phone,
      `Merci${name}. Vos ${total} invitations sont débloquées.\n\nUtilisez-les pour lancer votre propre campagne : vous choisissez un sujet, LEMO rédige la question, et une ou plusieurs personnes de votre choix (${total} au maximum) vous répondent à chaud, sur WhatsApp.`,
      { buttons: [{ id: 'campaign_start', title: 'Créer ma campagne' }] },
    );
  }
  await logEvent(member.id, variant, 'shown');
  return variant;
}

// Texte partagé par la variante A (ouvert après le clic suivi sur /go/i/CODE).
export function inviteShareText(inviteCode) {
  return `Je vous invite sur LEMO : la data émotionnelle en temps réel, en un message WhatsApp. Accès sur invitation uniquement, essayez : ${config.publicUrl}/i/${inviteCode}`;
}

// ---------- Variante B, côté dirigeant ----------
export async function wantsCampaign(msg, member) {
  if (member.variant !== 'B' || member.opted_out_at) return false;
  if (!(msg.buttonId === 'campaign_start' || START_RE.test(msg.body || ''))) return false;
  return !(await one('select 1 from campaigns where member_id=$1', [member.id])); // une seule campagne par personne
}

// ---------- Fin de démo : plus aucun appel à l'IA ----------
// Tout message après la démo (ou après la campagne) reçoit ce message fixe : inviter 5 personnes,
// ou contacter l'équipe LEMO (le WhatsApp perso du fondateur, message prérempli).
export async function isFounder(phone) {
  return Boolean(await one('select 1 from companies where $1 = any(owner_phones)', [phone]));
}

export async function endOfDemo(msg, member) {
  if (!(await recordInbound(msg, { role: 'respondent' }))) return 'ignored:duplicate';
  // Relance : le message de fin ne part qu'une fois par démo (chaque message envoyé coûte).
  if (member.track === 'relance') {
    const shown = await one(`select 1 from ab_events where member_id=$1 and kind='limit_shown'
      and created_at >= coalesce((select max(created_at) from ab_events where member_id=$1 and kind='relance_start'), 'epoch') limit 1`, [member.id]);
    if (shown) return 'demo_finished_silent';
  }
  const total = member.invites_total;
  await reply(
    msg.phone,
    `Votre démo LEMO est terminée, merci pour ces échanges.\n\nPour aller plus loin :\n${member.track === 'relance' ? '' : `• inviter ${total} personnes à vivre LEMO : ${config.publicUrl}/go/i/${member.invite_code}\n`}• en savoir plus sur la mise en place de LEMO : contactez l'équipe LEMO avec le bouton.`,
    { cta: { text: 'Contacter LEMO', url: `${config.publicUrl}/go/r/${member.invite_code}`, footer: 'Réponse personnelle, sans engagement' } },
  );
  await logEvent(member.id, member.variant, 'limit_shown');
  return 'demo_finished';
}

// Message prérempli vers l'équipe LEMO (le fondateur), quand on touche « Contacter LEMO ».
export function referentText(firstName) {
  return `Bonjour, c'est ${firstName || 'moi'}. J'ai testé LEMO et j'aimerais en savoir plus sur sa mise en place.`;
}

// Participant qui réécrit après avoir répondu : un merci fixe, sans IA.
export async function participantDone(phone) {
  return one(`select r.id, c.register, c.max_responses, m.first_name as leader from campaign_responses r join campaigns c on c.id=r.campaign_id join members m on m.id=c.member_id
    where r.phone_hash=$1 and r.state='done' order by r.completed_at desc limit 1`, [phoneHash(phone)]);
}
export async function participantAfter(msg, r) {
  if (!(await recordInbound(msg, { role: 'respondent' }))) return 'ignored:duplicate';
  if (!r.leader || r.max_responses) return 'participant_after_silent'; // démo générique : plus de réponse, pour ne pas consommer de crédits
  await reply(msg.phone, T(r, `Merci, ton retour a bien été transmis à ${r.leader}. Pour découvrir LEMO à ton tour, écris « Hey LEMO ».`, `Merci, votre retour a bien été transmis à ${r.leader}. Pour découvrir LEMO à votre tour, écrivez « Hey LEMO ».`));
  return 'participant_after';
}

export async function startCampaign(msg, member) {
  if (!(await recordInbound(msg, { role: 'respondent' }))) return 'ignored:duplicate';
  await query(`update members set state='awaiting_campaign_topic', updated_at=now() where id=$1`, [member.id]);
  await logEvent(member.id, 'B', 'cta_click');
  await reply(
    msg.phone,
    "Très bien. Sur quel moment voulez-vous leur ressenti ?\n\nPar exemple : l'accueil de votre restaurant ce midi, la réunion d'équipe de ce matin, la livraison d'une commande client. En une phrase, par écrit ou en vocal.",
  );
  return 'campaign_start';
}

export async function receiveTopic(msg, member) {
  if (!(await recordInbound(msg, { role: 'respondent' }))) return 'ignored:duplicate';
  const topic = spoken(msg);
  if (!topic) {
    await reply(msg.phone, "Je n'ai pas pu lire ce message. Dites-moi en une phrase sur quel moment vous voulez leur avis.");
    return 'campaign_unreadable';
  }
  const generic = Boolean(member.relance_id && (await one('select generic from relances where id=$1', [member.relance_id]))?.generic);
  const draft = { ...(await campaignDraft({ leaderName: member.first_name, topic, feedback: generic })), register: 'vous' };
  const cap = generic ? GENERIC_CAMPAIGN_CAP : null;
  let code = null;
  for (let i = 0; !code && i < 5; i++) {
    const c = newCode();
    if (!(await one('select 1 from campaigns where code=$1', [c]))) code = c;
  }
  const forward = forwardMessage({ leader: member.first_name, register: draft.register, subject: draft.subject, code });
  await query(
    `insert into campaigns (code, member_id, topic, title, subject, register, question, forward_message, max_responses) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [code, member.id, topic, draft.title, draft.subject, draft.register, draft.question, forward, cap],
  );
  await query(`update members set state='experienced', updated_at=now() where id=$1`, [member.id]);
  await logEvent(member.id, generic ? 'R' : 'B', 'campaign_created');
  const n = cap || member.invites_total;
  await reply(
    msg.phone,
    `*Votre campagne est prête*\n*Sujet :* ${draft.title}\n*La question :* « ${draft.question} »\n\nTouchez le bouton et choisissez une ou plusieurs personnes, ${n} au maximum : le message est prêt. Les premiers retours arrivent en quelques minutes, ici, sans leur numéro.`,
    { cta: { text: 'Envoyer la campagne', url: `${config.publicUrl}/go/c/${code}`, footer: `${n} personnes maximum · sans leur numéro` } },
  );
  return 'campaign_created';
}

// Le message que le dirigeant transfère : qui demande, sur quoi, combien de temps, ce que devient la réponse.
export function forwardMessage({ leader, register, subject, code }) {
  const who = leader || 'moi';
  const link = `${config.publicUrl}/c/${code}`;
  if (!leader) return `Bonjour, j'aimerais votre ressenti, à chaud, sur ${subject}. Je teste LEMO : deux petites questions sur WhatsApp, une minute, par écrit ou en vocal. Votre réponse me sera transmise sans votre numéro. Pour répondre : ${link}`;
  return register === 'vous'
    ? `Bonjour, c'est ${who}. J'aimerais votre ressenti, à chaud, sur ${subject}. Je teste LEMO : deux petites questions sur WhatsApp, une minute, par écrit ou en vocal. Votre réponse me sera transmise sans votre numéro. Pour répondre : ${link}`
    : `Salut, c'est ${who}. J'aimerais ton ressenti, à chaud, sur ${subject}. Je teste LEMO : deux petites questions sur WhatsApp, une minute, par écrit ou en vocal. Ta réponse me sera transmise sans ton numéro. Pour répondre : ${link}`;
}

// Message prérempli quand un participant ouvre le lien /c/CODE.
export function participantHello(campaign, leader) {
  return `Hey LEMO, je réponds à ${leader || 'ta campagne'} (campagne ${campaign.code})`;
}

// ---------- Variante B, côté participant ----------

export async function campaignByCode(code) {
  return one(
    `select c.*, m.first_name as leader, m.phone as leader_phone, m.invites_total, m.track from campaigns c join members m on m.id=c.member_id where c.code=$1`,
    [String(code || '').toUpperCase()],
  );
}

export async function participantInProgress(phone) {
  return one(
    `select r.*, c.code, c.question, c.topic, c.register, c.title, c.member_id, c.max_responses, m.first_name as leader, m.track
     from campaign_responses r join campaigns c on c.id=r.campaign_id join members m on m.id=c.member_id
     where r.phone_hash=$1 and r.state in ('awaiting_answer','awaiting_followup') order by r.created_at desc limit 1`,
    [phoneHash(phone)],
  );
}

export async function participantStart(msg, code) {
  if (!(await recordInbound(msg, { role: 'respondent' }))) return 'ignored:duplicate';
  const c = await campaignByCode(code);
  if (!c) {
    await reply(msg.phone, "Ce lien de campagne n'est plus valable. Demande à la personne qui te l'a envoyé de t'en renvoyer un.");
    return 'campaign_unknown';
  }
  const hash = phoneHash(msg.phone);
  const existing = await one('select * from campaign_responses where campaign_id=$1 and phone_hash=$2', [c.id, hash]);
  if (!existing) {
    const { n } = await one(`select count(*)::int as n from campaign_responses where campaign_id=$1`, [c.id]);
    if (n >= (c.max_responses || c.invites_total)) {
      await reply(msg.phone, `Merci ! ${c.leader ? `La campagne de ${c.leader}` : 'Cette campagne'} a déjà reçu toutes ses réponses.`);
      return 'campaign_full';
    }
    await query(`insert into campaign_responses (campaign_id, phone_hash, phone) values ($1,$2,$3)`, [c.id, hash, msg.phone]);
  } else {
    await query(`update campaign_responses set state='awaiting_answer', phone=$2 where id=$1 and state <> 'done'`, [existing.id, msg.phone]);
  }
  await logEvent(c.member_id, trackVariant(c), 'participant_start');
  await reply(
    msg.phone,
    T(
      c,
      `Bonjour, je suis LEMO. ${c.leader} aimerait ton ressenti, à chaud. Ta réponse lui sera transmise, sans ton numéro. Écris STOP pour arrêter.`,
      c.leader ? `Bonjour, je suis LEMO. ${c.leader} aimerait votre ressenti, à chaud. Votre réponse lui sera transmise, sans votre numéro. Écrivez STOP pour arrêter.` : 'Bonjour, je suis LEMO. On aimerait votre ressenti, à chaud. Votre réponse sera transmise à la personne qui vous a envoyé ce lien, sans votre numéro. Écrivez STOP pour arrêter.',
    ),
  );
  await pause(PAUSE_MS);
  await reply(msg.phone, c.question);
  return 'participant_start';
}

export async function participantAnswer(msg, r) {
  if (!(await recordInbound(msg, { role: 'respondent' }))) return 'ignored:duplicate';
  const text = spoken(msg);
  if (!text) {
    await reply(msg.phone, T(r, "Je n'ai pas pu lire ce message. Tu peux répondre par écrit ou en vocal.", "Je n'ai pas pu lire ce message. Vous pouvez répondre par écrit ou en vocal."));
    return 'participant_unreadable';
  }
  if (r.state === 'awaiting_answer') {
    react(msg, '👍');
    const account = await accountOf(r.member_id);
    const { question } = await blindSpotQuestion({
      experience: text, register: 'vous', account, participant: true,
      instruction: r.max_responses ? `Retour global sur « ${r.topic} » : relance pour faire dire ce qui n'a pas été dit (en réunion, en face), un exemple concret ou ce qu'il faudrait changer en premier. Pas de question sur le ressenti.` : '',
    });
    await query(`update campaign_responses set answer=$2, followup=$3, state='awaiting_followup' where id=$1`, [r.id, text, question]);
    await reply(msg.phone, question);
    return 'participant_answer';
  }
  react(msg, smileyFor(text));
  const report = await campaignResponseAnalysis({ topic: r.topic, question: r.question, answer: r.answer, followup: r.followup, followupAnswer: text, account: await accountOf(r.member_id) });
  report.quote = verifiedQuote(report.quote, r.answer, text);
  await query(`update campaign_responses set followup_answer=$2, analysis=$3, state='done', completed_at=now(), phone=null where id=$1`, [r.id, text, JSON.stringify(report)]);
  await logEvent(r.member_id, trackVariant(r), 'participant_done');
  await reply(
    msg.phone,
    T(
      r,
      `Merci, ton retour est transmis à ${r.leader}. LEMO est en accès sur invitation : pour le vivre à ton tour, écris « Hey LEMO ».`,
      r.max_responses ? `Merci, votre retour est transmis${r.leader ? ` à ${r.leader}` : ''}. Bonne journée !` : r.leader ? `Merci, votre retour est transmis à ${r.leader}. LEMO est en accès sur invitation : pour le vivre à votre tour, écrivez « Hey LEMO ».` : 'Merci, votre retour est transmis. Bonne journée !',
    ),
  );
  await notifyLeader(r, report);
  return 'participant_done';
}

// Campagne lancée depuis une relance : l'enjeu du compte (sa douleur) oriente la relance et l'analyse des retours.
async function accountOf(memberId) {
  const a = await one('select r.org, r.pain from members m join relances r on r.id=m.relance_id where m.id=$1', [memberId]);
  return a?.pain ? a : null;
}

// Le retour arrive au dirigeant sur WhatsApp, s'il a écrit à LEMO dans les dernières 24 h (règle WhatsApp).
// Sinon il reste consultable dans le CRM.
async function notifyLeader(r, report) {
  const leader = await one('select id, phone, phone_hash, opted_out_at from members where id=$1', [r.member_id]);
  if (!leader?.phone || leader.opted_out_at) return;
  const recent = await one(`select 1 from messages where phone_hash=$1 and direction='in' and created_at > now() - interval '23 hours 50 minutes' limit 1`, [leader.phone_hash]);
  if (!recent) return;
  const { n } = await one(`select count(*)::int as n from campaign_responses where campaign_id=$1 and state='done'`, [r.campaign_id]);
  const lines = (report.lemo_lines || []).filter((l) => !/^d[ée]tail/i.test(l.label)).slice(0, 3);
  await reply(leader.phone, [`*Retour ${n} · ${r.title}*`, ...lines.map((l) => `*${l.label} :* ${l.text}`), report.quote ? `_« ${report.quote} »_` : null].filter(Boolean).join('\n'));
}

export async function optOutParticipant(hash) {
  const rows = await query(
    `update campaign_responses set state='stopped', phone=null, answer=null, followup_answer=null, analysis=null where phone_hash=$1 and state <> 'done' returning id`,
    [hash],
  );
  return rows.length > 0;
}
