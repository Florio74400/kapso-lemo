// Circuit « relance » : un lien unique préparé par le fondateur pour un compte (UTMB, Accor Arena…).
// Lien /r/CODE -> « Bonjour David, Florio vous a préparé une démo LEMO » -> WhatsApp
// -> moment marquant (question pensée pour son monde) -> relance angle mort -> synthèse
// -> campagne DÉJÀ rédigée pour son public (bénévoles, invités VIP…), à transférer en une touche
// -> retours à chaud -> fin de démo avec « Contacter LEMO ». Pas de test A/B, pas d'invitations en cascade.
import crypto from 'node:crypto';
import { config } from './config.js';
import { query, one } from './db.js';
import { reply, recordInbound, phoneHash, keepTyping, react, smileyFor } from './conversation.js';
import { relanceDraft } from './llm.js';
import { forwardMessage, logEvent } from './campaigns.js';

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

export const RELANCE_RE = /\(relance\s+([A-Z0-9]{6})\)/i;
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
  return `Bonjour ${r.first_name}, j'ai préparé pour ${r.org} une démo LEMO de deux minutes, directement sur WhatsApp. Vous la vivez vous-même, puis vous la faites vivre à votre public (${r.audience}). Voici votre lien : ${config.publicUrl}/r/${r.code}`;
}

export async function listRelances() {
  const rows = await query(`select r.*,
      m.id as member_id, m.state as member_state, m.updated_at as member_updated_at, m.report,
      (select count(*)::int from ab_events e where e.member_id=m.id and e.kind='forward_click') as forwarded,
      (select count(*)::int from campaign_responses x join campaigns c on c.id=x.campaign_id where c.member_id=m.id) as participants,
      (select count(*)::int from campaign_responses x join campaigns c on c.id=x.campaign_id where c.member_id=m.id and x.state='done') as answers,
      (select count(*)::int from ab_events e where e.member_id=m.id and e.kind='referent_click') as contacted_lemo
    from relances r left join members m on m.relance_id=r.id
    order by r.created_at desc`);
  for (const r of rows) if (typeof r.report === 'string') r.report = JSON.parse(r.report);
  return rows;
}

// ---------- Côté WhatsApp ----------
export async function welcomeRelance(msg, code) {
  if (!(await recordInbound(msg, { role: 'unknown' }))) return 'ignored:duplicate';
  const r = await one('select * from relances where code=$1', [String(code).toUpperCase()]);
  if (!r) {
    await reply(msg.phone, "Ce lien de démo n'est plus valable. Florio vous en enverra un nouveau.");
    return 'relance_unknown';
  }
  const hash = phoneHash(msg.phone);
  await query(
    `insert into members (phone_hash, phone, first_name, track, relance_id, invites_total, state) values ($1,$2,$3,'relance',$4,5,'awaiting_experience')
     on conflict (phone_hash) do update set phone=excluded.phone, first_name=excluded.first_name, track='relance', relance_id=excluded.relance_id,
       invites_total=greatest(members.invites_total, 5), opted_out_at=null, sector=null, state='awaiting_experience', updated_at=now()`,
    [hash, msg.phone, r.first_name, r.id],
  );
  await query('delete from opt_outs where phone_hash=$1', [hash]);
  const m = await one('select id from members where phone_hash=$1', [hash]);
  await logEvent(m.id, 'R', 'relance_start');
  const lines = [
    `Bonjour ${r.first_name}. Je suis LEMO, le moteur d'analyse émotionnelle en temps réel : avant, pendant et après chaque expérience. Florio vous a préparé cette démo pour ${r.org}.`,
    "Elle se fait en deux temps : vous la vivez vous-même, puis vous la faites vivre à votre public. Vos réponses restent confidentielles. Écrivez STOP à tout moment pour tout arrêter.",
    r.moment_question,
  ];
  for (const [i, line] of lines.entries()) {
    if (i) await pause(PAUSE_MS);
    await reply(msg.phone, line);
  }
  return 'relance_welcome';
}

// Après la synthèse : la campagne préparée pour son public, prête à transférer.
export async function relanceEnding(member, phone) {
  const r = await one('select * from relances where id=$1', [member.relance_id]);
  if (!r) return;
  let c = await one('select * from campaigns where member_id=$1 order by created_at desc limit 1', [member.id]);
  if (!c) {
    const code = await uniqueCode('campaigns');
    const forward = forwardMessage({ leader: r.first_name, register: 'vous', subject: r.campaign_subject, code });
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
