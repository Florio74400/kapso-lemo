// Démo de la plateforme Simond : onglet « Participants » d'une campagne (T2, T3, T4 du document pour Riad).
// Rien n'est envoyé par l'API : chaque action ouvre un lien wa.me dans le WhatsApp perso de la personne qui fait la démo.
// Les lignes fictives envoient toutes vers le numéro de Florio ; un participant ajouté en direct reçoit sur son vrai numéro.
import { query, one } from './db.js';
import { config } from './config.js';
import { phoneHash } from './conversation.js';
import { normPhone } from './relances.js';

export const DEMO_PHONE = '33685531739'; // Florio : toutes les lignes fictives envoient ici
export const CAMPAIGN = { name: 'Leki Skytera Carbon Lite_LK1', product: 'Leki Skytera Carbon Lite', folder: 'BÂTONS SS28', since: '2026-11-10', channel: 'Pull', code: 'SIMOND' };
export const INACTIVE_DAYS = 30;

const day = 86400000;
const ago = (d) => new Date(Date.now() - d * day);
const SEEDS = [
  { sid: 21, first_name: 'Paul', last_name: 'Martin', display_phone: '+33 6 12 34 56 78', grp: 'Moniteurs ESF', accepted: 39, last: 6, answers: 8, last_text: 'Poignée confortable même avec les gants, par contre la dragonne frotte un peu au poignet.' },
  { sid: 14, first_name: 'Lucas', last_name: 'Bernard', display_phone: '+33 6 48 21 90 13', grp: 'Guides Chamonix', accepted: 41, last: 38, answers: 3, last_text: 'Le blocage a lâché deux fois en descente, j’ai dû resserrer à la main.' },
  { sid: 9, first_name: 'Claire', last_name: 'Dumas', display_phone: '+33 7 61 02 47 85', grp: 'Moniteurs ESF', accepted: 41, last: 11, answers: 7, last_text: 'Très léger, je ne le sens pas dans le sac. Rien à signaler sur la tenue.', informed: 2 },
  { sid: 27, first_name: 'Julie', last_name: 'Roux', display_phone: '+33 6 77 35 12 64', grp: 'Club alpin', accepted: 35, last: 31, answers: 2, last_text: 'Plus léger que l’ancien modèle, mais la pointe s’use vite sur le rocher.' },
  { sid: 6, first_name: 'Florio', last_name: 'Hummel', phone: DEMO_PHONE, display_phone: '+33 6 85 53 17 39', grp: 'Équipe LEMO', accepted: 36, last: 34, answers: 4, last_text: 'Super en montée, un peu court pour la descente en neige profonde.' },
  { sid: 31, first_name: 'Thomas', last_name: 'Garnier', display_phone: '+33 6 02 88 41 57', grp: 'Guides Chamonix', invited: 3 },
];

export const campaignLink = async () => {
  const r = await one('select wa_message from relances where code=$1', [CAMPAIGN.code]).catch(() => null);
  return `https://wa.me/${config.whatsappDisplayNumber || 'NUMERO'}?text=${encodeURIComponent(r?.wa_message || 'Je participe au test interne des produits Simond')}`;
};

async function seed() {
  if (await one('select 1 from simond_demo_participants limit 1')) return;
  for (const s of SEEDS) {
    await query(
      `insert into simond_demo_participants (sid, first_name, last_name, phone, display_phone, grp, demo, invited_at, accepted_at, last_at, answers, last_text, informed_at)
       values ($1,$2,$3,$4,$5,$6,true,$7,$8,$9,$10,$11,$12)`,
      [s.sid, s.first_name, s.last_name, s.phone || null, s.display_phone, s.grp, ago(s.invited ?? (s.accepted ?? 0) + 1), s.accepted != null ? ago(s.accepted) : null, s.last != null ? ago(s.last) : null, s.answers || 0, s.last_text || null, s.informed != null ? ago(s.informed) : null],
    );
  }
}

// Participants, avec les vraies données quand la personne a validé l'accord sur le numéro LEMO (même numéro de téléphone).
export async function participants() {
  await seed();
  const rows = await query('select * from simond_demo_participants order by created_at, sid');
  for (const p of rows) {
    p.target = p.demo && p.phone !== DEMO_PHONE ? DEMO_PHONE : p.phone;
    if (!p.phone) continue;
    const m = await one(`select m.created_at, m.scenario_answers from members m join relances r on r.id=m.relance_id where m.phone_hash=$1 and r.code=$2`, [phoneHash(p.phone), CAMPAIGN.code]).catch(() => null);
    if (!m) continue;
    const answers = (typeof m.scenario_answers === 'string' ? JSON.parse(m.scenario_answers) : m.scenario_answers) || [];
    const last = answers.filter((a) => a?.when).sort((a, b) => new Date(b.when) - new Date(a.when))[0];
    p.live = true;
    p.accepted_at = m.created_at;
    p.answers = answers.length;
    p.last_at = last?.when || null;
    p.last_text = last?.answer || null;
  }
  return rows;
}

export async function state() {
  return (await one('select closed_at from simond_demo_state where id=1')) || { closed_at: null };
}

export async function add({ first_name, last_name, phone, email, grp }) {
  const p = normPhone(phone);
  if (!first_name?.trim() || !last_name?.trim() || p.length < 8) return null;
  const sid = ((await one('select max(sid) as m from simond_demo_participants'))?.m || 30) + 1;
  return one(
    `insert into simond_demo_participants (sid, first_name, last_name, phone, display_phone, email, grp, invited_at) values ($1,$2,$3,$4,$5,$6,$7,now()) returning *`,
    [sid, first_name.trim().slice(0, 60), last_name.trim().slice(0, 60), p, `+${p}`, email?.trim().slice(0, 120) || null, grp?.trim().slice(0, 60) || null],
  );
}

export async function mark(id, action) {
  const col = { relance: 'relanced_at', inform: 'informed_at', invite: 'invited_at' }[action];
  if (!col) return;
  await query(`update simond_demo_participants set ${col}=now() where id=$1`, [id]);
}
export async function close(closed) {
  await query(`insert into simond_demo_state (id, closed_at) values (1, $1) on conflict (id) do update set closed_at=$1`, [closed ? new Date() : null]);
}
export async function reset() {
  await query('delete from simond_demo_participants');
  await query('delete from simond_demo_state');
}
