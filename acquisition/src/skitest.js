// Ski test grand public (ZAG, journées de test à Chamonix).
// QR code collé sur chaque paire -> message prérempli avec le modèle et la longueur -> niveau + taille (boutons)
// -> ressenti au retour (vocal ou écrit) -> l'IA traduit ses mots en diagnostic -> la longueur conseillée vient
// du guide des tailles (code, pas l'IA) -> réponse au skieur + fiche au magasin, sans intervention humaine.
import { query, one } from './db.js';
import { config } from './config.js';
import { skiFeedback } from './llm.js';
import { notifyStoreCard } from './notify.js';

// Paires de démo (un QR code par paire). Longueurs disponibles : à remplacer par le guide des tailles ZAG.
export const SKIS = [
  { name: 'MATA', length: 170, lengths: [156, 163, 170, 177] },
  { name: 'SLAP 92', length: 178, lengths: [164, 171, 178, 185] },
  { name: 'UBAC 89', length: 178, lengths: [163, 170, 178, 184] },
  { name: 'SLAP 100', length: 185, lengths: [171, 178, 185, 191] },
];
export const STORE = 'le magasin partenaire ZAG de Chamonix';
export const skiOptIn = (s) => `Je teste le ZAG ${s.name} en ${s.length} cm et j'accepte d'être recontacté par ZAG et ses magasins partenaires.`;
export const skiLink = (s) => `https://wa.me/${config.whatsappDisplayNumber || 'NUMERO'}?text=${encodeURIComponent(skiOptIn(s))}`;
export const SKI_RE = /je teste le zag (.+?) en (\d{3}) ?cm/i;

const LEVELS = { lvl_1: 'Débutant', lvl_2: 'Intermédiaire', lvl_3: 'Confirmé' };
const HEIGHTS = [
  { id: 'h_1', title: 'Moins de 1,55 m', cm: 150 },
  { id: 'h_2', title: '1,55 m à 1,65 m', cm: 160 },
  { id: 'h_3', title: '1,65 m à 1,75 m', cm: 170 },
  { id: 'h_4', title: '1,75 m à 1,85 m', cm: 180 },
  { id: 'h_5', title: 'Plus de 1,85 m', cm: 190 },
];
export const ISSUE_LABELS = { trop_long: 'trop long pour lui', trop_court: 'trop court pour lui', trop_raide: 'trop raide pour son niveau', trop_souple: 'trop souple pour lui', trop_lourd: 'trop lourd', autre: 'un souci à préciser', aucun: 'aucun souci' };
const ISSUE_FOR_YOU = { trop_raide: 'un peu raide pour vous', trop_souple: 'un peu souple pour vous', trop_lourd: 'un peu lourd pour vous', autre: 'pas tout à fait adapté' };
export const VERDICT_LABELS = { adore: 'A adoré', bien: 'A aimé', mitige: 'Mitigé', pas_pour_moi: 'Pas pour lui' };
export const INTENT_LABELS = { achat: 'Veut l’acheter', hesite: 'Hésite', non: 'Pas d’achat', inconnu: 'Non exprimée' };

const norm = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const firstName = (t) => (t.name || '').trim().split(/\s+/)[0] || '';

// Guide des tailles (règle simple, à remplacer par celle de ZAG) : débutant taille - 15 cm, intermédiaire - 8, confirmé = taille.
export function idealLength(heightCm, level) {
  if (!heightCm) return null;
  return heightCm - ({ Débutant: 15, Intermédiaire: 8, Confirmé: 0 }[level] ?? 8);
}
export function recommendLength(t, issue) {
  const ski = SKIS.find((s) => s.name === t.ski);
  const lengths = ski?.lengths || [];
  const i = lengths.indexOf(t.length);
  if (i < 0) return null;
  if (issue === 'trop_long' && i > 0) {
    const ideal = idealLength(t.height_cm, t.level);
    const shorter = lengths.slice(0, i).reverse();
    return shorter.find((l) => ideal == null || l <= ideal + 4) ?? shorter[shorter.length - 1];
  }
  if (issue === 'trop_court' && i < lengths.length - 1) return lengths[i + 1];
  return null;
}

// Fiche en cours pour ce numéro (3 jours : la durée des journées de test).
export async function current(hash) {
  return one(`select * from ski_tests where phone_hash=$1 and state <> 'stopped' and updated_at > now() - interval '3 days' order by updated_at desc limit 1`, [hash]);
}
export async function stop(hash) {
  await query(`update ski_tests set state='stopped', updated_at=now() where phone_hash=$1 and state <> 'stopped'`, [hash]);
}

// Scan d'un QR code. Un skieur qui teste une deuxième paire ne répond pas deux fois au niveau et à la taille.
export async function start(msg, ctx, match) {
  const { hash, reply, recordInbound } = ctx;
  if (!(await recordInbound(msg, { role: 'respondent' }))) return 'ignored:duplicate';
  const known = SKIS.find((s) => norm(s.name) === norm(match[1]).trim());
  const ski = known?.name || match[1].trim().toUpperCase();
  const length = Number(match[2]);
  const prev = await one(`select level, height_label, height_cm, name from ski_tests where phone_hash=$1 and level is not null and height_cm is not null and created_at > now() - interval '3 days' order by created_at desc limit 1`, [hash]);
  await query(`update ski_tests set state='stopped', updated_at=now() where phone_hash=$1 and state in ('awaiting_level','awaiting_height')`, [hash]);
  const name = msg.profileName ? String(msg.profileName).slice(0, 120) : prev?.name || null;
  if (prev) {
    await query(`insert into ski_tests (phone, phone_hash, name, ski, length, level, height_label, height_cm, state) values ($1,$2,$3,$4,$5,$6,$7,$8,'awaiting_feedback')`, [msg.phone, hash, name, ski, length, prev.level, prev.height_label, prev.height_cm]);
    await reply(msg.phone, `C'est parti pour le *${ski}* en *${length} cm* !\n\nAu retour, dites-moi ce que vous avez ressenti, en vocal ou par écrit, avec vos mots. Bonne descente 🙂`);
    return 'ski:again';
  }
  await query(`insert into ski_tests (phone, phone_hash, name, ski, length) values ($1,$2,$3,$4,$5)`, [msg.phone, hash, name, ski, length]);
  await reply(msg.phone, `Bienvenue au ski test ZAG ! Vous partez avec le *${ski}* en *${length} cm*.\n\nDeux questions rapides pour que nos conseils collent à votre façon de skier. Quel est votre niveau ?`, {
    buttons: Object.entries(LEVELS).map(([id, title]) => ({ id, title })),
  });
  return 'ski:started';
}

export async function answer(msg, t, ctx) {
  const { reply, recordInbound, keepTyping } = ctx;
  if (!(await recordInbound(msg, { role: 'respondent' }))) return 'ignored:duplicate';
  const text = (msg.kind === 'audio' ? msg.transcript : msg.body)?.trim() || '';
  const nt = norm(text);

  if (t.state === 'awaiting_level') {
    const level = LEVELS[msg.buttonId] || (/debut/.test(nt) ? 'Débutant' : /inter|moyen/.test(nt) ? 'Intermédiaire' : /confirm|expert|bon/.test(nt) ? 'Confirmé' : null);
    if (!level) {
      await reply(msg.phone, 'Quel est votre niveau ?', { buttons: Object.entries(LEVELS).map(([id, title]) => ({ id, title })) });
      return 'ski:level_again';
    }
    await query(`update ski_tests set level=$2, state='awaiting_height', updated_at=now() where id=$1`, [t.id, level]);
    await reply(msg.phone, 'Et votre taille ?', { list: { button: 'Choisir ma taille', rows: HEIGHTS.map(({ id, title }) => ({ id, title })) } });
    return 'ski:level';
  }

  if (t.state === 'awaiting_height') {
    let h = HEIGHTS.find((x) => x.id === msg.buttonId);
    if (!h) {
      const m = nt.match(/(1)[ ,.m]*([0-9]{2})|\b(1[4-9][0-9]|20[0-9])\b/);
      const cm = m ? (m[3] ? Number(m[3]) : 100 + Number(m[2])) : null;
      if (cm) h = { title: `${Math.floor(cm / 100)},${String(cm % 100).padStart(2, '0')} m`, cm };
    }
    if (!h) {
      await reply(msg.phone, 'Et votre taille ?', { list: { button: 'Choisir ma taille', rows: HEIGHTS.map(({ id, title }) => ({ id, title })) } });
      return 'ski:height_again';
    }
    await query(`update ski_tests set height_label=$2, height_cm=$3, state='awaiting_feedback', updated_at=now() where id=$1`, [t.id, h.title, h.cm]);
    await reply(msg.phone, `Merci ! Bonne descente 🙂\n\nAu retour, dites-moi ce que vous avez ressenti avec ce ski, en vocal ou par écrit, avec vos mots : facile ou pas à tourner, stable en vitesse, fatigant… Pas besoin d'être expert.`);
    return 'ski:height';
  }

  if (t.state === 'awaiting_choice' && (msg.buttonId === 'ski_book' || msg.buttonId === 'ski_no')) {
    const booked = msg.buttonId === 'ski_book';
    await query(`update ski_tests set booked=$2, state='done', updated_at=now() where id=$1`, [t.id, booked]);
    if (booked) {
      await reply(msg.phone, `C'est noté ! ${STORE[0].toUpperCase()}${STORE.slice(1)} a votre fiche et vous recontacte sur ce numéro pour fixer le moment.\n\nBon ski à Chamonix 🙂`);
      notifyStoreCard({ title: `Ski test ZAG : ${firstName(t) || 'un testeur'} veut passer au magasin`, body: storeCard({ ...t, booked: true }) }).catch(() => {});
    } else {
      await reply(msg.phone, `Pas de souci, merci pour votre retour, il part directement aux ingénieurs ZAG.\n\nPour tester un autre ski, scannez le QR code collé dessus. Bon ski 🙂`);
    }
    return booked ? 'ski:booked' : 'ski:declined';
  }

  if (t.state === 'done' && !text) return 'ski:ignored';
  if (!text) {
    await reply(msg.phone, 'Dites-moi ce que vous avez ressenti avec ce ski, en vocal ou par écrit 🙂');
    return 'ski:empty';
  }

  // Ressenti (premier message, ou complément après coup) : analyse, longueur conseillée, réponse, fiche magasin.
  const first = t.state === 'awaiting_feedback';
  const feedback = [t.feedback, text].filter(Boolean).join('\n');
  keepTyping();
  const a = await skiFeedback({ ski: t.ski, length: t.length, level: t.level, height: t.height_label, text: feedback }).catch((e) => {
    console.error('[ski test] analyse :', e.message);
    return null;
  });
  const reco = a ? recommendLength(t, a.issue) : null;
  const row = await one(
    `update ski_tests set feedback=$2, analysis=$3, reco_length=$4, state=$5, updated_at=now() where id=$1 returning *`,
    [t.id, feedback, a ? JSON.stringify(a) : null, reco, first ? 'awaiting_choice' : t.state],
  );
  if (!first) {
    await reply(msg.phone, 'Merci, c’est ajouté à votre fiche.');
    return 'ski:more';
  }
  const fiche = { ...row, analysis: a };
  await reply(msg.phone, skierReply(fiche), { buttons: [{ id: 'ski_book', title: 'Réserver un essai' }, { id: 'ski_no', title: 'Non merci' }] });
  notifyStoreCard({ title: `Ski test ZAG : fiche de ${firstName(row) || 'un testeur'} (${row.ski})`, body: storeCard(fiche) }).catch(() => {});
  return 'ski:analysed';
}

// Réponse au skieur, construite par le code à partir du diagnostic : la taille conseillée ne vient jamais de l'IA.
export function skierReply(t) {
  const a = t.analysis || {};
  const hi = firstName(t) ? `Merci ${firstName(t)} !` : 'Merci !';
  const ski = `*${t.ski}* en *${t.length} cm*`;
  const why = a.explanation ? ` : ${a.explanation.replace(/[.\s]+$/, '')}` : '';
  if (t.reco_length && a.issue === 'trop_long') return `${hi} D'après ce que vous décrivez, le ${ski} est un peu long pour vous${why}.\nEn *${t.reco_length} cm*, il sera plus facile à emmener.\n\nPassez dans ${STORE} : on vous le fait essayer dans la bonne taille.`;
  if (t.reco_length && a.issue === 'trop_court') return `${hi} D'après ce que vous décrivez, le ${ski} est un peu court pour vous${why}.\nEn *${t.reco_length} cm*, il sera plus stable.\n\nPassez dans ${STORE} : on vous le fait essayer dans la bonne taille.`;
  if (a.issue && a.issue !== 'aucun') return `${hi} D'après ce que vous décrivez, le ${ski} est ${ISSUE_FOR_YOU[a.issue] || 'pas tout à fait adapté'}${why}.\n\n${STORE[0].toUpperCase()}${STORE.slice(1)} peut vous faire essayer le modèle ZAG le plus adapté à votre ski.`;
  if (a.verdict === 'pas_pour_moi' || a.verdict === 'mitige') return `${hi} Votre retour part directement aux ingénieurs ZAG.\n\nSi vous voulez trouver le ski qui vous correspond, ${STORE} vous conseille et vous fait essayer un autre modèle.`;
  return `${hi} Le ${ski} vous a plu, et il est bien à votre mesure.\n\nSi vous voulez le garder, ${STORE} vous le réserve, avec l'offre testeur.`;
}

// Fiche envoyée au chef de magasin (notification) et affichée dans le CRM.
export function storeCard(t) {
  const a = t.analysis || {};
  return [
    `${t.name || 'Testeur'} · ${t.level || '?'} · ${t.height_label || '?'}`,
    `A testé : ${t.ski} en ${t.length} cm`,
    a.quote ? `Ressenti : « ${a.quote} »` : null,
    a.issue ? `Analyse : ${a.issue === 'aucun' ? (VERDICT_LABELS[a.verdict] || '').toLowerCase() + ', aucun souci' : ISSUE_LABELS[a.issue]}` : null,
    t.reco_length ? `Conseil : ${t.ski} en ${t.reco_length} cm` : null,
    t.booked ? 'Veut passer au magasin : rappelez-le' : null,
    t.phone ? `Contact : +${t.phone}` : null,
  ].filter(Boolean).join('\n');
}

export async function list() {
  const rows = await query(`select * from ski_tests where state <> 'stopped' or analysis is not null order by updated_at desc limit 200`);
  for (const r of rows) if (typeof r.analysis === 'string') r.analysis = JSON.parse(r.analysis);
  return rows;
}
export async function clear() {
  await query('delete from ski_tests');
}
