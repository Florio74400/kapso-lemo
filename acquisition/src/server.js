// Serveur Démo LEMO : webhook Kapso + CRM de la démo (prospection, relances) + simulateur (mode démo).
import crypto from 'node:crypto';
import express from 'express';
import QRCode from 'qrcode';
import { config, llmMode, kapsoLive } from './config.js';
import { initDb, query, one, dbKind } from './db.js';
import { verifySignature, sign, extractMessages } from './kapso.js';
import { handleInbound, createCollection, waLink, phoneHash, drainQueues } from './conversation.js';
import { buildReport } from './report.js';
import { startJobs } from './jobs.js';
import * as V from './views.js';
const { esc } = V;
import { invitePage } from './invite-page.js';
import { prospectionView, unlimitedView, guidedFormView, testsView, skiTestView, settingsView, architectureView, costsView, loginView, campaignPage, relancesView, relanceFormView, scenarioView, atelierView } from './crm-view.js';
const MAIN_INVITE_CODE = 'LEMO'; // lien d'invitation principal : https://…/r/LEMO
import { normName, saveGuided, listUnlimited, addUnlimited, removeUnlimited, saveRelance, listRelances, relanceInvite, saveScenario, fillRelance, relanceText, newDraft, studioTurn, validateDraft, CAPTAIN_EMAIL, CAPTAIN_SUBJECT, linkStats } from './relances.js';
import { costReport } from './costs.js';
import * as skitest from './skitest.js';
import * as simond from './simond-demo.js';
import { simondView } from './simond-view.js';
import { listDeals, createDeal, updateDeal, deleteDeal, isUuid } from './deals.js';
import { wordingView, videoView, dealsView } from './pilot-view.js';
import { logEvent, inviteShareText, campaignByCode, participantHello, referentText, trackVariant } from './campaigns.js';

// Les robots d'aperçu (WhatsApp, réseaux) ne comptent ni comme des visites ni comme des clics.
const deviceOf = (req) => (/iPhone|iPad|Android|Mobile/i.test(req.get('user-agent') || '') ? 'mobile' : 'ordinateur');
const isPreviewBot = (req) => {
  const ua = req.get('user-agent') || '';
  return !/Mozilla/.test(ua) || /facebookexternalhit|bot|crawler|preview/i.test(ua); // le robot d'aperçu WhatsApp n'a pas « Mozilla »
};
import { INVITES_PER_MEMBER, SECTORS, SECTOR_PROMPT, THIN_WORDS } from './onboarding.js';
import fs from 'node:fs';

const MARK = fs.readFileSync(new URL('../public/lemo-mark.svg', import.meta.url), 'utf8').replace('fill="#1A1A1A"', 'fill="currentColor"');
import { dashboardPng } from './dashboard-card.js';
import { alertStats, sendNow, addDailyInfo } from './alerts.js';
import { PRESETS, presetConfig } from './optins.js';

// ---------------- Webhook ----------------
// 1) vérifie la signature, 2) enregistre l'événement (anti-doublon par X-Idempotency-Key),
// 3) répond 200 tout de suite, 4) traite en arrière-plan.
export async function receiveWebhook(rawBody, headers) {
  if (!verifySignature(rawBody, headers['x-webhook-signature'])) return { status: 401 };
  const event = headers['x-webhook-event'] || '';
  let payload;
  try {
    payload = JSON.parse(rawBody.toString('utf8'));
  } catch {
    return { status: 400 };
  }
  const key = headers['x-idempotency-key'] || crypto.createHash('sha256').update(rawBody).digest('hex');
  const row = await one(
    `insert into webhook_events (idempotency_key, payload) values ($1,$2) on conflict (idempotency_key) do nothing returning id`,
    [key, JSON.stringify({ event, payload })],
  );
  if (!row) return { status: 200, duplicate: true };
  const done = processEvent(row.id, event, payload);
  return { status: 200, done };
}

export async function processEvent(id, event, payload) {
  try {
    if (event === 'whatsapp.message.received') {
      for (const m of extractMessages(payload)) await handleInbound(m);
    }
    await query(`update webhook_events set status='done' where id=$1`, [id]);
  } catch (err) {
    console.error('[webhook] traitement échoué :', err);
    await query(`update webhook_events set status='error', error=$2 where id=$1`, [id, String(err.message).slice(0, 500)]);
  }
}

// ---------------- Authentification admin ----------------
export function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(pw, salt, 64);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}
function checkPassword(pw, stored) {
  const [, salt, hash] = String(stored).split('$');
  if (!salt || !hash) return false;
  const h = crypto.scryptSync(pw, Buffer.from(salt, 'hex'), 64);
  return crypto.timingSafeEqual(h, Buffer.from(hash, 'hex'));
}
function makeToken(companyId) {
  const exp = Date.now() + 12 * 3600 * 1000;
  const data = `${companyId}.${exp}`;
  return `${data}.${crypto.createHmac('sha256', config.appSecret).update(data).digest('hex')}`;
}
function readToken(token) {
  const [id, exp, sig] = String(token || '').split('.');
  if (!id || !exp || !sig) return null;
  const expected = crypto.createHmac('sha256', config.appSecret).update(`${id}.${exp}`).digest('hex');
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  return Number(exp) > Date.now() ? id : null;
}
function cookies(req) {
  return Object.fromEntries((req.headers.cookie || '').split(';').map((c) => c.trim().split('=').map(decodeURIComponent)).filter((p) => p[0]));
}

const loginAttempts = new Map();

export function createApp() {
  const app = express();
  app.disable('x-powered-by');

  app.get('/health', (_req, res) => res.json({ ok: true, db: dbKind(), ai: llmMode(), whatsapp: kapsoLive() ? 'kapso' : 'simulated' }));

  // ---------------- Lien d'invitation ----------------
  // Page d'aperçu (logo + titre) lue par WhatsApp quand le lien est partagé, puis redirection
  // immédiate vers la conversation WhatsApp avec « Hey LEMO ! » prérempli. Rien à installer.
  app.use('/public', express.static(new URL('../public', import.meta.url).pathname, { maxAge: '7d' }));
  // Schéma personnalisé envoyé sur WhatsApp à la fin de la première expérience (adresse non devinable).
  // « Vue dirigeant » fictive (plus envoyée dans le parcours ; gardée pour en discuter en interne).
  app.get('/v/dirigeant.png', (_req, res) => res.set('Content-Type', 'image/png').set('Cache-Control', 'public, max-age=86400').send(dashboardPng()));

  // Test A/B : liens suivis. Variante A, « Envoyer l'invitation » ; variante B, « Envoyer la campagne ».
  app.get('/go/i/:code', async (req, res) => {
    const m = await one('select id, variant, invite_code from members where invite_code=$1', [String(req.params.code).toUpperCase()]);
    if (!m) return res.redirect(302, `${config.publicUrl}/i`);
    if (!isPreviewBot(req)) await logEvent(m.id, m.variant || 'A', 'cta_click');
    res.redirect(302, `https://wa.me/?text=${encodeURIComponent(inviteShareText(m.invite_code))}`);
  });
  app.get('/go/r/:code', async (req, res) => {
    const m = await one('select id, variant, first_name from members where invite_code=$1', [String(req.params.code).toUpperCase()]);
    const owner = (await one('select owner_phones from companies order by created_at limit 1'))?.owner_phones?.[0];
    if (!owner) return res.redirect(302, `${config.publicUrl}/i`);
    if (m && !isPreviewBot(req)) await logEvent(m.id, m.variant, 'referent_click');
    res.redirect(302, `https://wa.me/${owner}?text=${encodeURIComponent(referentText(m?.first_name))}`);
  });
  // Ancien bouton e-mail de la team LEMO : ouvre un e-mail prêt (WhatsApp n'accepte que des liens https).
  app.get(['/go/m', '/go/m/:code'], async (req, res) => {
    const m = req.params.code ? await one('select id from members where invite_code=$1', [String(req.params.code).toUpperCase()]) : null;
    if (m && !isPreviewBot(req)) await logEvent(m.id, 'R', 'captain_mail_click');
    const mailto = `mailto:${CAPTAIN_EMAIL}?subject=${encodeURIComponent(CAPTAIN_SUBJECT)}`;
    res.send(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Contacter LEMO</title><style>body{font-family:-apple-system,sans-serif;display:grid;place-items:center;min-height:90vh;text-align:center;color:#1A1A1A}a{display:inline-block;margin-top:18px;background:#1A1A1A;color:#fff;padding:14px 22px;border-radius:6px;text-decoration:none}</style><div><p>Écrire à la team LEMO</p><a href="${mailto}">${CAPTAIN_EMAIL}</a></div><script>location.href=${JSON.stringify(mailto)}</script>`);
  });
  app.get('/go/c/:code', async (req, res) => {
    const c = await campaignByCode(req.params.code);
    if (!c) return res.status(404).send('Campagne introuvable');
    if (!isPreviewBot(req)) await logEvent(c.member_id, trackVariant(c), 'forward_click');
    res.redirect(302, `https://wa.me/?text=${encodeURIComponent(c.forward_message)}`);
  });
  // Lien reçu par un participant : aperçu WhatsApp (« Florio vous demande votre avis »), puis ouverture de WhatsApp.
  app.get('/c/:code', async (req, res) => {
    const c = await campaignByCode(req.params.code);
    if (!c) return res.status(404).send('Ce lien de campagne n’est plus valable.');
    const { n } = await one('select count(*)::int as n from campaign_responses where campaign_id=$1', [c.id]);
    if (n >= (c.max_responses || c.invites_total || 5)) return res.status(410).send('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Campagne complète</title><p style="font-family:-apple-system,sans-serif;text-align:center;margin-top:40vh">Cette campagne a reçu toutes ses réponses. Merci !</p>');
    if (!isPreviewBot(req)) await logEvent(c.member_id, trackVariant(c), 'participant_open');
    const wa = `https://wa.me/${config.whatsappDisplayNumber}?text=${encodeURIComponent(participantHello(c, c.leader))}`;
    res.send(campaignPage({ campaign: c, wa, base: config.publicUrl }));
  });

  // Lien de relance préparé pour un compte : « Bonjour David, Florio vous a préparé une démo LEMO ».
  // Lien de démo. La racine de l'adresse publique (https://demo.lemohq.com/) sert la démo générique, comme /r/LEMO.
  // Sur toute autre adresse (ancienne adresse Railway, tests), la racine reste l'entrée du CRM.
  app.get('/', async (req, res, next) => {
    if (req.hostname !== new URL(config.publicUrl).hostname) return next();
    req.params = { code: MAIN_INVITE_CODE };
    req.isRoot = true;
    return serveRelance(req, res);
  });
  // Lien court d'un membre de l'équipe (demo.lemohq.com/1 = Mehdi) : la démo générique, à son nom, suivie à part.
  app.get('/:slot', async (req, res, next) => {
    if (!/^\d{1,2}$/.test(req.params.slot)) return next();
    const u = await one('select m.invite_code from unlimited_inviters u join members m on m.phone=u.phone where u.short_link=$1 and m.invite_code is not null', [req.params.slot]);
    if (!u) return next();
    req.params = { code: MAIN_INVITE_CODE, inviter: u.invite_code };
    req.ogPath = `/${req.originalUrl.split('?')[0].replace(/^\//, '')}`;
    return serveRelance(req, res);
  });
  // Avis mis au propre : un geste copie le texte et ouvre la page Google du magasin (Google ne permet pas de pré-remplir).
  app.get('/avis/:token', async (req, res) => {
    const m = await one(`select m.review_text, r.cta_url from members m join relances r on r.id=m.relance_id where m.review_token=$1`, [String(req.params.token)]);
    if (!m?.review_text) return res.status(404).send('Ce lien n’est plus valable.');
    const url = /^https?:\/\//i.test(m.cta_url || '') ? m.cta_url : `${config.publicUrl}/avis-demo`;
    res.send(`<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Votre avis</title>
<style>body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;margin:0;background:#fff;color:#1A1A1A;padding:24px 18px;box-sizing:border-box}main{max-width:440px;margin:0 auto}h1{font-size:20px;margin:6px 0 4px}p{color:#555;line-height:1.5;font-size:15px}.box{border:1px solid #E9E9EC;border-radius:14px;padding:14px;font-size:16px;line-height:1.5;white-space:pre-wrap;margin:14px 0}button,a.b{display:block;width:100%;box-sizing:border-box;text-align:center;border:0;border-radius:12px;padding:15px;font-size:16px;font-weight:600;cursor:pointer;text-decoration:none}button{background:#1A1A1A;color:#fff}a.b{background:#fff;color:#1A1A1A;border:1px solid #E9E9EC;margin-top:10px}.ok{color:#1E8A63;font-size:14px;text-align:center;min-height:20px;margin-top:8px}</style>
<main><h1>Votre avis est prêt</h1><p>Un geste : le bouton copie votre avis et ouvre la page Google du magasin.</p>
<ol style="color:#555;font-size:15px;line-height:1.6;padding-left:20px;margin:8px 0 0"><li>Choisissez vos étoiles</li><li>Collez votre avis : appui long dans la zone de texte puis « Coller » (Ctrl+V sur ordinateur)</li><li>Touchez « Publier »</li></ol>
<div class="box" id="t">${esc(m.review_text)}</div>
<button id="go" type="button">Copier mon avis et ouvrir Google</button><div class="ok" id="ok"></div>
<a class="b" href="${esc(url)}">Ouvrir Google sans copier</a></main>
<script>(function(){var t=document.getElementById('t').textContent,u=${JSON.stringify(url)};
document.getElementById('go').addEventListener('click',function(){var done=function(){document.getElementById('ok').textContent='Avis copié';setTimeout(function(){location.href=u},450)};
if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(t).then(done,function(){fallback();done()})}else{fallback();done()}
function fallback(){var a=document.createElement('textarea');a.value=t;document.body.appendChild(a);a.select();try{document.execCommand('copy')}catch(e){}document.body.removeChild(a)}});})();</script></html>`);
  });
  // Démo : ce que serait la page d'avis Google du magasin (aucun avis n'est publié).
  app.get('/avis-demo', (_req, res) => res.send(`<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Avis Google · démo LEMO</title>
<style>body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;margin:0;background:#fff;color:#1A1A1A;display:grid;place-items:center;min-height:100vh;padding:24px;box-sizing:border-box}main{max-width:380px;text-align:center}.st{font-size:40px;letter-spacing:6px;color:#F5B400}h1{font-size:20px;margin:14px 0 8px}p{color:#555;line-height:1.5;font-size:15px}.box{border:1px solid #E9E9EC;border-radius:12px;padding:12px;text-align:left;color:#999;margin-top:14px;min-height:70px}</style>
<main><div class="st">★★★★★</div><h1>Ici s’ouvrirait la page d’avis Google du magasin</h1><p>Dans le vrai parcours, ce bouton ouvre directement la fiche Google du magasin, prête à noter : la personne choisit ses étoiles, colle son message, publie. Deux gestes.</p><div class="box">Collez votre message ici…</div><p style="font-size:13px;margin-top:18px">Démo LEMO : aucun avis n’est publié.</p></main></html>`));
  app.get(['/r/:code', '/r/:code/:inviter'], (req, res) => serveRelance(req, res));
  async function serveRelance(req, res) {
    const r = await one('select id, code, first_name, org, draft, generic, mode, feedback_mode, landing_title, landing_lines, landing_button, wa_message from relances where code=$1', [String(req.params.code).toUpperCase()]);
    if (!r) return res.status(404).send('Ce lien de démo n’est plus valable.');
    if (r.draft) return res.status(404).send('Cette démo est en cours de préparation.');
    // Démo générique : « Florio vous invite à tester LEMO », ou le prénom de la personne dont c'est le lien (/r/LEMO/CODE).
    let inviterCode = null;
    if (r.generic || r.mode === 'guided') {
      const who = req.params.inviter ? await one('select invite_code, first_name from members where invite_code=$1', [String(req.params.inviter).toUpperCase()]) : null;
      inviterCode = who?.invite_code || null;
      const name = who ? String(who.first_name || '').trim().split(/\s+/)[0] : config.founderName;
      // Titre court, sans « analyse » : un aperçu tronqué (notification) ne doit jamais couper sur « anal… ».
      if (r.generic) r.landing_title = name ? `${name} vous invite à tester LEMO\nsur WhatsApp.` : 'Vous avez reçu une invitation à tester LEMO\nsur WhatsApp.';
      else {
        r.landing_title = who && name ? `${name} vous invite à tester\nla démo LEMO pour ${r.org}.` : `${config.founderName} vous a préparé\nune démo LEMO pour ${r.org}.`;
        r.wa_message ||= `Bonjour LEMO, c'est {prenom}. Je souhaite tester la démo LEMO pour ${r.org}.`;
      }
      r.preview_desc = 'Une invitation privée. Vivez la data émotionnelle en temps réel, en un message WhatsApp.';
      r.ask_name = true;
      // Retours produits : pas de prénom demandé, le message d'engagement part tel quel.
      if (r.feedback_mode) { r.ask_name = false; r.nocode = true; }
    }
    if (!isPreviewBot(req) && req.query.demo !== '1') {
      await query('update relances set opened_at=coalesce(opened_at, now()) where id=$1', [r.id]);
      await query(`insert into relance_events (relance_id, kind, device, source) values ($1,'view',$2,$3)`, [r.id, deviceOf(req), inviterCode]).catch(() => {});
    }
    const wa = `https://wa.me/${config.whatsappDisplayNumber}?text=${encodeURIComponent(relanceText(r, inviterCode))}`;
    res.send(invitePage({ wa, waNumber: config.whatsappDisplayNumber, base: config.publicUrl, inviter: config.founderName, relance: { ...r, wa_text: r.wa_message, inviter_code: inviterCode, inviter_path: req.params.inviter || null, og_url: req.isRoot ? `${config.publicUrl}/` : req.ogPath ? `${config.publicUrl}${req.ogPath}` : null } }));
  }

  // Suivi de l'entonnoir : clic sur « Continuer » (le prénom n'est pas enregistré ici).
  app.post('/i/evt', async (req, res) => {
    const code = String(req.query.c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12) || null;
    const rcode = String(req.query.r || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
    const isrc = String(req.query.i || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12) || null;
    if (req.query.k === 'continue' && rcode) await query(`insert into relance_events (relance_id, kind, device, source) select id, 'continue', $2, $3 from relances where code=$1`, [rcode, deviceOf(req), isrc]).catch(() => {});
    // Démo générique : qui invite qui (le message WhatsApp ne porte plus de code)
    const icode = String(req.query.i || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
    const iname = normName(req.query.n);
    if (req.query.k === 'continue' && rcode && iname) {
      await query(`insert into pending_invites (relance_id, inviter_code, name_norm) select id, $2, $3 from relances where code=$1 and (generic or mode='guided')`, [rcode, icode || null, iname]).catch(() => {});
    }
    else if (req.query.k === 'continue') await query(`insert into invite_events (kind, code) values ('continue',$1)`, [code]).catch(() => {});
    res.sendStatus(204);
  });

  // Lien général (/i : « Florio t'invite sur LEMO ») ou lien personnel d'un membre (/i/CODE : « Marc t'invite sur LEMO »).
  app.get(['/i', '/i/:code'], async (req, res) => {
    let code = null;
    let inviter = null;
    if (req.params.code) {
      const m = await one(
        `select first_name, invite_code, exists(select 1 from companies c where m.phone = any(c.owner_phones)) as founder from members m where invite_code=$1`,
        [req.params.code.toUpperCase()],
      );
      // Le lien du fondateur affiche toujours son prénom, même s'il a testé le parcours sous un autre nom.
      if (m) ({ invite_code: code, first_name: inviter } = { ...m, first_name: m.founder ? config.founderName : m.first_name });
    }
    // les robots d'aperçu (WhatsApp, réseaux) ne comptent pas comme des visites
    if (!isPreviewBot(req)) {
      await query(`insert into invite_events (kind, code) values ('view',$1)`, [code]).catch(() => {});
    }
    const wa = `https://wa.me/${config.whatsappDisplayNumber}?text=${encodeURIComponent('Hey LEMO !')}`;
    res.send(invitePage({ wa, waNumber: config.whatsappDisplayNumber, base: config.publicUrl, inviter: inviter || config.founderName, code }));
  });

  app.post('/webhooks/kapso', express.raw({ type: '*/*', limit: '1mb' }), async (req, res) => {
    const r = await receiveWebhook(req.body, req.headers);
    res.sendStatus(r.status);
  });

  app.use(express.urlencoded({ extended: false }));
  app.use(express.json());

  // Protection CSRF simple : les POST doivent venir de notre propre origine.
  app.use((req, res, next) => {
    if (req.method !== 'POST') return next();
    const origin = req.headers.origin;
    if (origin && new URL(origin).host !== req.headers.host) return res.sendStatus(403);
    next();
  });

  app.get('/login', (_req, res) => res.send(loginView({ logo: MARK })));
  app.post('/login', async (req, res) => {
    const ip = req.ip;
    const a = loginAttempts.get(ip) || { n: 0, t: Date.now() };
    if (Date.now() - a.t > 15 * 60 * 1000) Object.assign(a, { n: 0, t: Date.now() });
    if (a.n >= 10) return res.status(429).send(loginView({ logo: MARK, error: 'Trop de tentatives, réessayez dans 15 minutes.' }));
    // Admin principal, ou accès supplémentaire rattaché à l'entreprise (company_logins).
    const c = (await one('select * from companies where lower(admin_email)=lower($1)', [req.body.email || '']))
      || (await one(`select c.*, l.password_hash as admin_password_hash from company_logins l join companies c on c.id=l.company_id where lower(l.email)=lower($1)`, [req.body.email || '']));
    if (!c || !checkPassword(req.body.password || '', c.admin_password_hash)) {
      a.n++;
      loginAttempts.set(ip, a);
      return res.status(401).send(loginView({ logo: MARK, error: 'E-mail ou mot de passe incorrect.' }));
    }
    loginAttempts.delete(ip);
    const secure = config.publicUrl.startsWith('https') ? '; Secure' : '';
    res.setHeader('Set-Cookie', `lemo_session=${encodeURIComponent(makeToken(c.id))}; HttpOnly; SameSite=Lax; Path=/; Max-Age=43200${secure}`);
    res.redirect('/prospection');
  });
  app.get('/logout', (_req, res) => {
    res.setHeader('Set-Cookie', 'lemo_session=; Path=/; Max-Age=0');
    res.redirect('/login');
  });

  // Toutes les routes suivantes exigent une session ; chaque entreprise ne voit que ses données.
  const auth = async (req, res, next) => {
    const id = readToken(cookies(req).lemo_session);
    const company = id ? await one('select * from companies where id=$1', [id]) : null;
    if (!company) return res.redirect('/login');
    req.company = company;
    next();
  };
  const banner = () => ({
    demo: config.demoMode && !kapsoLive(),
    text: [
      config.demoMode && !kapsoLive() ? 'Mode démo : aucun message WhatsApp réel n’est envoyé. Utilisez le <a href="/demo">simulateur</a>.' : '',
      llmMode() === 'simulated' ? 'Analyse IA simulée (pas de clé Claude configurée) : résultats indicatifs uniquement.' : '',
    ]
      .filter(Boolean)
      .join(' '),
  });
  const page = (req, title, body) => V.layout({ title, body, company: req.company, banner: banner() });

  const ownCollection = (req) => one('select * from collections where id=$1 and company_id=$2', [req.params.id, req.company.id]);

  app.get('/collections', auth, async (req, res) => {
    const collections = await query(
      `select c.*, (select count(*)::int from feedbacks f where f.collection_id=c.id) as n,
              (select count(*)::int from feedbacks f where f.collection_id=c.id and f.urgency in ('high','medium')) as alerts
       from collections c where c.company_id=$1 order by c.created_at desc`,
      [req.company.id],
    );
    res.send(page(req, 'Collectes', V.dashboardPage({ collections, presets: PRESETS })));
  });

  app.post('/collections', auth, async (req, res) => {
    // "feedback" = question ouverte ; sinon nom d'un modèle de lien d'inscription (src/optins.js)
    const preset = PRESETS[req.body.kind] ? req.body.kind : null;
    const kind = preset ? 'alerts' : 'feedback';
    const cfg = preset ? presetConfig(preset) : null;
    const title = String(req.body.title || '').trim().slice(0, 80) || cfg?.title || '';
    const question = String(req.body.question || '').trim().slice(0, 300) || cfg?.eod_question || 'Comment avez-vous vécu votre expérience ? Racontez-nous librement, par écrit ou en vocal.';
    if (!title || !question) return res.redirect('/');
    if (cfg && req.body.question?.trim()) cfg.eod_question = question;
    const col = await createCollection(req.company.id, title, question, kind, cfg);
    res.redirect(`/collections/${col.id}`);
  });

  app.get('/collections/:id', auth, async (req, res) => {
    const col = await ownCollection(req);
    if (!col) return res.sendStatus(404);
    let report;
    let synthesisError = null;
    try {
      report = await buildReport(col, req.company);
    } catch (err) {
      console.error('[synthèse]', err.message);
      synthesisError = 'La synthèse n’a pas pu être générée. Réessayez.';
      report = { ...(await import('./report.js').then((m) => m.collectionStats(col.id))), threshold: req.company.privacy_threshold, belowThreshold: false, synthesis: null };
    }
    const feedbacks = await query('select * from feedbacks where collection_id=$1 order by created_at desc', [col.id]);
    const alertData = col.kind === 'alerts' ? await alertStats(col) : null;
    res.send(page(req, col.title, V.collectionPage({ col, report, feedbacks, link: waLink(col.code, col.kind), synthesisError, alertData, notice: req.query.notice })));
  });

  app.get('/collections/:id/qr.png', auth, async (req, res) => {
    const col = await ownCollection(req);
    if (!col) return res.sendStatus(404);
    res.type('png').send(await QRCode.toBuffer(waLink(col.code, col.kind), { width: 400, margin: 1 }));
  });

  app.post('/collections/:id/status', auth, async (req, res) => {
    const col = await ownCollection(req);
    if (!col) return res.sendStatus(404);
    await query('update collections set status=$2 where id=$1', [col.id, col.status === 'open' ? 'closed' : 'open']);
    res.redirect(`/collections/${col.id}`);
  });

  app.post('/collections/:id/send-now', auth, async (req, res) => {
    const col = await ownCollection(req);
    if (!col || col.kind !== 'alerts') return res.sendStatus(404);
    const r = await sendNow(col.id, req.body.type === 'eod' ? 'eod' : 'morning');
    const notice = `${r.sent} message(s) envoyé(s)${r.skipped ? `, ${r.skipped} non envoyé(s) : fenêtre WhatsApp de 24 h fermée` : ''}${r.noInfo ? `, ${r.noInfo} sans info du jour à envoyer` : ''}.`;
    res.redirect(`/collections/${col.id}?notice=${encodeURIComponent(notice)}`);
  });

  app.post('/collections/:id/daily-info', auth, async (req, res) => {
    const col = await ownCollection(req);
    if (!col || col.kind !== 'alerts') return res.sendStatus(404);
    const day = /^\d{4}-\d{2}-\d{2}$/.test(req.body.day || '') ? req.body.day : null;
    const body = String(req.body.body || '').trim().slice(0, 500);
    if (day && body) await addDailyInfo(col.id, day, body);
    res.redirect(`/collections/${col.id}?notice=${encodeURIComponent(day && body ? 'Info du jour enregistrée.' : 'Date ou texte manquant.')}`);
  });

  app.post('/collections/:id/synthesis', auth, async (req, res) => {
    const col = await ownCollection(req);
    if (!col) return res.sendStatus(404);
    await buildReport(col, req.company, { force: true }).catch((e) => console.error(e.message));
    res.redirect(`/collections/${col.id}`);
  });

  // CRM Early adopters : qui recontacter, avec un message WhatsApp prêt (mise en page dédiée, pensée pour le mobile).
  // Prospection = inconnus : parcours d'invitation historique (/i) ou lien d'invitation générique (/r/LEMO).
  const PROSPECT = `(m.track='prospection' or exists (select 1 from relances g where g.id=m.relance_id and g.generic))`;
  const MEMBER_FILTERS = {
    todo: `${PROSPECT} and m.report is not null and m.contacted_at is null and m.opted_out_at is null`,
    wip: `${PROSPECT} and m.report is null and m.opted_out_at is null`,
    done: `${PROSPECT} and m.contacted_at is not null and m.opted_out_at is null`,
    all: PROSPECT,
  };
  // Personnes + leurs campagnes et retours (pour les fiches dépliables).
  async function loadMembers(where, limit = 300) {
    const members = await query(`select m.*, i.first_name as inviter, rl.org as relance_org,
        (select count(*)::int from members x where x.invited_by=m.id) as invited_count,
        (select string_agg(coalesce(x.first_name, 'sans prénom'), ', ' order by x.created_at) from members x where x.invited_by=m.id) as invitees
      from members m left join members i on i.id=m.invited_by left join relances rl on rl.id=m.relance_id
      where ${where} order by m.updated_at desc limit ${limit}`);
    for (const m of members) if (typeof m.report === 'string') m.report = JSON.parse(m.report);
    const ids = members.map((m) => m.id);
    const camps = ids.length ? await query(`select * from campaigns where member_id = any($1::uuid[]) order by created_at desc`, [ids]) : [];
    const resps = camps.length ? await query(`select campaign_id, state, analysis, completed_at from campaign_responses where campaign_id = any($1::uuid[]) order by created_at`, [camps.map((c) => c.id)]) : [];
    for (const c of camps) c.responses = resps.filter((r) => r.campaign_id === c.id).map((r) => ({ ...r, analysis: typeof r.analysis === 'string' ? JSON.parse(r.analysis) : r.analysis }));
    for (const m of members) m.campaigns = camps.filter((c) => c.member_id === m.id);
    return members;
  }
  const eventPeople = async (variant) => Object.fromEntries((await query(
    `select kind, count(distinct member_id)::int as people, count(*)::int as n from ab_events where variant=$1 group by kind`, [variant],
  )).map((r) => [r.kind, r]));

  // Plus de Homepage : tout commence par la Prospection.
  app.get('/', auth, (_req, res) => res.redirect(302, '/prospection'));
  app.get('/early-adopters', auth, (req, res) => res.redirect(301, `/prospection${req.query.f ? `?f=${encodeURIComponent(req.query.f)}` : ''}`));

  // Lien d'invitation à copier : la démo générique /r/LEMO si elle existe, sinon le lien personnel du fondateur
  // (ses invités lui sont rattachés), sinon le lien général.
  async function mainInviteUrl(req) {
    const generic = await one(`select code from relances where code=$1 and not draft`, [MAIN_INVITE_CODE]);
    // « INVITE » ne peut pas être un code d'invitation généré (pas de I) : la page affiche le prénom du fondateur.
    // Changer ce suffixe force WhatsApp à recalculer l'aperçu du lien.
    if (generic) return `${config.publicUrl}/`; // https://demo.lemohq.com/ : la démo générique
    const owner = (req.company.owner_phones || [])[0];
    const me = owner ? await one('select invite_code from members where phone_hash=$1', [phoneHash(owner)]) : null;
    return `${config.publicUrl}/i${me?.invite_code ? `/${me.invite_code}` : ''}`;
  }

  // Prospection : lien d'invitation -> secteur -> démo -> campagne (option B) -> retours.
  app.get('/prospection', auth, async (req, res) => {
    const filter = MEMBER_FILTERS[req.query.f] ? req.query.f : 'all';
    const counts = await one(`select ${Object.entries(MEMBER_FILTERS).map(([k, w]) => `count(*) filter (where ${w})::int as ${k}`).join(', ')} from members m`);
    const members = await loadMembers(MEMBER_FILTERS[filter]);
    // Un bloc par lien : le lien principal (Florio, avec son lien personnel) et les liens courts de l'équipe (demo.lemohq.com/1…).
    const owner = (req.company.owner_phones || [])[0];
    const me = owner ? await one('select invite_code from members where phone=$1', [owner]) : null;
    const sources = [{ label: config.founderName, url: await mainInviteUrl(req), stats: await linkStats(MAIN_INVITE_CODE, 7, ['', me?.invite_code].filter((x) => x !== undefined && x !== null)) }];
    for (const u of await query(`select u.name, u.short_link, m.invite_code from unlimited_inviters u join members m on m.phone=u.phone where u.short_link is not null and m.invite_code is not null order by u.short_link`)) {
      sources.push({ label: u.name, url: `${config.publicUrl}/${u.short_link}`, stats: await linkStats(MAIN_INVITE_CODE, 7, [u.invite_code]) });
    }
    res.send(prospectionView({ company: req.company, members, counts, filter, sources, todo: counts.todo }));
  });
  // Ajouter des invitations à une personne (+1, +5). On reste en nombre limité : 100 au plus.
  app.post('/early-adopters/:id/invites', auth, async (req, res) => {
    const add = Math.min(20, Math.max(1, Number(req.body.add) || 0));
    await query('update members set invites_total=least(100, invites_total+$2) where id::text=$1', [req.params.id, add]);
    res.redirect(303, /\/(prospection|$)/.test(new URL(req.get('referer') || 'http://x/prospection').pathname) ? req.get('referer') : '/prospection?f=all');
  });
  app.post('/early-adopters/:id/note', auth, async (req, res) => {
    const note = String(req.body.note || '').trim().slice(0, 4000) || null;
    await query('update members set founder_note=$2, founder_note_at=now() where id::text=$1', [req.params.id, note]);
    res.sendStatus(204);
  });
  app.post('/early-adopters/:id/contacted', auth, async (req, res) => {
    await query('update members set contacted_at=now() where id::text=$1 and opted_out_at is null', [req.params.id]);
    res.sendStatus(204);
  });

  // ---------- Relances ----------
  const todoCount = async () => (await one(`select count(*)::int as n from members m where ${MEMBER_FILTERS.todo}`)).n;
  app.get('/relances', auth, async (req, res) => {
    res.send(relancesView({ company: req.company, relances: await listRelances(), todo: await todoCount(), base: config.publicUrl, invite: relanceInvite }));
  });
  // Relance guidée : contexte, parcours préparé par l'IA, modifiable.
  app.get('/relances/new', auth, async (req, res) => res.send(guidedFormView({ company: req.company, todo: await todoCount(), base: config.publicUrl })));
  app.get('/relances/:id', auth, async (req, res) => {
    const r = await one('select * from relances where id::text=$1', [req.params.id]);
    if (!r) return res.redirect('/relances');
    if (r.mode === 'guided') return res.send(guidedFormView({ company: req.company, r, todo: await todoCount(), base: config.publicUrl }));
    res.send(relanceFormView({ company: req.company, r, todo: await todoCount() }));
  });
  app.post(['/relances/guided', '/relances/:id/guided'], auth, async (req, res) => {
    const fill = req.body.action === 'fill';
    try {
      const { relance, note } = await saveGuided(req.body, req.params.id || null, { fill });
      if (fill || note) return res.send(guidedFormView({ company: req.company, r: relance, note, todo: await todoCount(), base: config.publicUrl }));
      res.redirect(303, '/tests-produits');
    } catch (err) {
      console.error('[relance guidée]', err.message);
      res.status(400).send(guidedFormView({ company: req.company, r: { ...req.body, id: req.params.id }, error: /Indiquez/.test(err.message) ? err.message : 'L’IA n’a pas pu préparer le parcours. Réessayez dans un instant.', todo: await todoCount(), base: config.publicUrl }));
    }
  });
  // Atelier : la démo construite en conversation avec l'IA
  app.post('/relances/atelier', auth, async (req, res) => {
    const r = await newDraft();
    res.redirect(303, `/relances/${r.id}/atelier`);
  });
  const atelier = async (req, res, r, error = '') => res.status(error ? 400 : 200).send(atelierView({ company: req.company, r, todo: await todoCount(), error, base: config.publicUrl, invite: relanceInvite }));
  app.get('/relances/:id/atelier', auth, async (req, res) => {
    const r = await one('select * from relances where id::text=$1', [req.params.id]);
    if (!r) return res.redirect('/relances');
    await atelier(req, res, r);
  });
  app.post('/relances/:id/atelier', auth, async (req, res) => {
    try {
      const { relance } = await studioTurn(req.params.id, req.body.message);
      res.redirect(303, `/relances/${relance.id}/atelier`);
    } catch (err) {
      console.error('[atelier]', err.message);
      const r = await one('select * from relances where id::text=$1', [req.params.id]);
      if (!r) return res.redirect('/relances');
      await atelier(req, res, r, 'L’IA n’a pas pu répondre. Réessayez dans un instant.');
    }
  });
  app.post('/relances/:id/atelier/valider', auth, async (req, res) => {
    try {
      const r = await validateDraft(req.params.id);
      res.redirect(303, `/relances/${r.id}/atelier`);
    } catch (err) {
      const r = await one('select * from relances where id::text=$1', [req.params.id]);
      if (!r) return res.redirect('/relances');
      await atelier(req, res, r, err.message);
    }
  });
  app.post('/relances/assist', auth, async (req, res) => {
    const id = req.body.id || null;
    try {
      const { relance, note, questions } = await fillRelance(req.body.notes, id);
      res.send(relanceFormView({ company: req.company, r: relance, note, questions, todo: await todoCount() }));
    } catch (err) {
      console.error('[assistant]', err.message);
      const r = id ? await one('select * from relances where id::text=$1', [id]) : {};
      res.status(400).send(relanceFormView({ company: req.company, r: r || {}, error: err.message, todo: await todoCount() }));
    }
  });
  app.get('/relances/:id/scenario', auth, async (req, res) => {
    const r = await one('select * from relances where id::text=$1', [req.params.id]);
    if (!r) return res.redirect('/relances');
    res.send(scenarioView({ company: req.company, r, todo: await todoCount() }));
  });
  app.post('/relances/:id/scenario', auth, async (req, res) => {
    let steps = [];
    try { steps = JSON.parse(req.body.steps_json || '[]'); } catch { steps = []; }
    try {
      const { relance, note } = await saveScenario(req.params.id, { ...req.body, steps });
      const msg = note || (req.body.action === 'ready' ? 'Scénario validé : le lien lance maintenant ce parcours.' : req.body.action === 'draft' ? 'Scénario repassé en brouillon : le lien lance la démo classique.' : 'Enregistré.');
      res.send(scenarioView({ company: req.company, r: relance, note: msg, todo: await todoCount() }));
    } catch (err) {
      console.error('[scénario]', err.message);
      const r = await one('select * from relances where id::text=$1', [req.params.id]);
      if (!r) return res.redirect('/relances');
      res.status(400).send(scenarioView({ company: req.company, r: { ...r, mode: req.body.mode, persona: req.body.persona, scenario_brief: req.body.scenario_brief, scenario: steps }, error: err.message, todo: await todoCount() }));
    }
  });
  app.post(['/relances', '/relances/:id'], auth, async (req, res) => {
    try {
      await saveRelance(req.body, req.params.id || null);
      res.redirect(303, '/relances');
    } catch (err) {
      res.status(400).send(relanceFormView({ company: req.company, r: { ...req.body, id: req.params.id }, error: err.message, todo: await todoCount() }));
    }
  });

  app.get('/settings', auth, async (req, res) => {
    const todo = await todoCount();
    const settings = {
      alert_email: req.company.alert_email,
      email_ready: Boolean(process.env.RESEND_API_KEY),
      ntfy_topic: process.env.NTFY_TOPIC || '',
      invites_per_member: INVITES_PER_MEMBER,
    };
    res.send(settingsView({ company: req.company, settings, saved: req.query.saved, todo }));
  });
  app.get('/tests-produits', auth, async (req, res) => {
    const tests = await query(`select * from relances where mode='guided' or (mode='scenario' and showcase) order by created_at desc`);
    for (const t of tests) {
      const ms = await query(`select id, coalesce(wa_name, first_name) as name, first_name, state, report, scenario_answers, opted_out_at, updated_at, wants_contact_at from members where relance_id=$1 order by updated_at desc`, [t.id]);
      for (const m of ms) if (typeof m.report === 'string') m.report = JSON.parse(m.report);
      t.members = ms;
    }
    res.send(testsView({ company: req.company, todo: await todoCount(), tests, base: config.publicUrl }));
  });
  // Démo plateforme Simond : onglet Participants (ajout, relance manuelle, informer, clôturer)
  app.get('/simond', auth, async (_req, res) => {
    res.send(simondView({ campaign: simond.CAMPAIGN, people: await simond.participants(), closed: (await simond.state()).closed_at, link: await simond.campaignLink(), inactiveDays: simond.INACTIVE_DAYS }));
  });
  app.post('/simond/participants', auth, async (req, res) => {
    const p = await simond.add(req.body || {});
    p ? res.json(p) : res.status(400).json({ error: 'invalid' });
  });
  app.post('/simond/participants/:id/:action', auth, async (req, res) => {
    if (!isUuid(req.params.id)) return res.sendStatus(404);
    await simond.mark(req.params.id, req.params.action);
    res.json({ ok: true });
  });
  app.post('/simond/close', auth, async (req, res) => {
    await simond.close(Boolean(req.body?.closed));
    res.json({ ok: true });
  });
  app.post('/simond/reset', auth, async (_req, res) => {
    await simond.reset();
    res.json({ ok: true });
  });
  app.get('/ski-test', auth, async (req, res) => {
    const tests = (await skitest.list()).map((t) => ({ ...t, card: skitest.storeCard(t) }));
    res.send(skiTestView({ company: req.company, todo: await todoCount(), skis: skitest.SKIS, tests, links: skitest.SKIS.map(skitest.skiLink) }));
  });
  app.get('/ski-test/qr/:i.png', auth, async (req, res) => {
    const s = skitest.SKIS[Number(req.params.i)];
    if (!s) return res.sendStatus(404);
    res.type('png').send(await QRCode.toBuffer(skitest.skiLink(s), { width: 400, margin: 1 }));
  });
  app.post('/ski-test/effacer', auth, async (_req, res) => {
    await skitest.clear();
    res.redirect(303, '/ski-test');
  });
  app.get('/illimites', auth, async (req, res) => {
    res.send(unlimitedView({ company: req.company, todo: await todoCount(), people: await listUnlimited(), saved: req.query.saved, error: req.query.err ? 'Indiquez un prénom et un numéro valide.' : null }));
  });
  app.post('/illimites', auth, async (req, res) => {
    const ok = await addUnlimited(req.body.name, req.body.phone);
    res.redirect(ok ? '/illimites?saved=1' : '/illimites?err=1');
  });
  app.post('/illimites/retirer', auth, async (req, res) => {
    await removeUnlimited(req.body.phone);
    res.redirect('/illimites?saved=1');
  });
  app.get('/costs', auth, async (req, res) => {
    res.send(costsView({ company: req.company, todo: await todoCount(), c: await costReport() }));
  });
  app.get('/settings/architecture', auth, (_req, res) => res.redirect(301, '/architecture'));
  app.get('/architecture', auth, async (req, res) => {
    const a = { founderName: config.founderName, invites: INVITES_PER_MEMBER, sectors: SECTORS, sectorPrompt: SECTOR_PROMPT, thinWords: THIN_WORDS };
    res.send(architectureView({ company: req.company, todo: await todoCount(), a }));
  });
  // ---------------- Pilotage : Wording pull and push, Deal en cours, Vidéo ----------------
  app.get('/wording', auth, async (req, res) => res.send(wordingView({ company: req.company, todo: await todoCount() })));
  app.get('/video', auth, async (req, res) => res.send(videoView({ company: req.company, todo: await todoCount() })));
  app.get('/deals', auth, async (req, res) => {
    res.send(dealsView({ company: req.company, todo: await todoCount(), deals: await listDeals(req.company.id) }));
  });
  app.post('/deals/api', auth, async (req, res) => {
    const deal = await createDeal(req.company.id, req.body);
    return deal ? res.json(deal) : res.status(400).json({ error: 'Nom manquant' });
  });
  app.post('/deals/api/:id', auth, async (req, res) => {
    const deal = isUuid(req.params.id) ? await updateDeal(req.company.id, req.params.id, req.body) : null;
    return deal ? res.json(deal) : res.status(404).json({ error: 'Introuvable' });
  });
  app.post('/deals/api/:id/delete', auth, async (req, res) => {
    const ok = isUuid(req.params.id) && (await deleteDeal(req.company.id, req.params.id));
    return ok ? res.json({ ok: true }) : res.status(404).json({ error: 'Introuvable' });
  });

  app.post('/settings', auth, async (req, res) => {
    const email = String(req.body.alert_email || '').trim().slice(0, 200);
    const alertEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
    const phone = String(req.body.owner_phone || '').replace(/[^0-9]/g, '');
    const phones = [phone, ...(req.company.owner_phones || []).slice(1)].filter((p) => p.length >= 8);
    await query('update companies set alert_email=$2, owner_phones=$3 where id=$1', [req.company.id, alertEmail, phones]);
    res.redirect('/settings?saved=1');
  });

  // ---------------- Simulateur (mode démo, jamais quand Kapso est branché) ----------------
  if (config.demoMode && !kapsoLive()) {
    const secret = config.kapsoWebhookSecret || (config.kapsoWebhookSecret = crypto.randomBytes(16).toString('hex'));
    app.get('/demo', auth, async (req, res) => {
      const collections = await query(`select * from collections where company_id=$1 and status='open' order by created_at desc`, [req.company.id]);
      res.send(page(req, 'Simulateur', V.demoPage({ collections, ownerPhone: req.company.owner_phones[0] || '33600000000' })));
    });
    app.post('/demo/send', auth, async (req, res) => {
      const phone = String(req.body.phone || '').replace(/[^0-9]/g, '');
      const text = String(req.body.text || '');
      const body = Buffer.from(JSON.stringify(fakeInbound({ phone, text, audio: Boolean(req.body.audio) })));
      const r = await receiveWebhook(body, {
        'x-webhook-signature': sign(body, secret),
        'x-webhook-event': 'whatsapp.message.received',
        'x-idempotency-key': crypto.randomUUID(),
      });
      res.sendStatus(r.status);
    });
    app.get('/demo/thread', auth, async (req, res) => {
      const phone = String(req.query.phone || '').replace(/[^0-9]/g, '');
      res.json(await query('select direction, kind, body, transcript from messages where phone_hash=$1 order by seq desc limit 60', [phoneHash(phone)]).then((r) => r.reverse()));
    });
  }

  return app;
}

// Construit un payload identique à un webhook Kapso v2 "whatsapp.message.received".
export function fakeInbound({ phone, text, audio = false, buttonId = null, profileName = null, flow = null }) {
  const id = `wamid.demo.${crypto.randomUUID()}`;
  const message = audio
    ? { id, timestamp: String(Math.floor(Date.now() / 1000)), type: 'audio', from: phone, audio: { id: 'media_demo' }, kapso: { direction: 'inbound', status: 'received', has_media: true, transcript: { text } } }
    : flow
      ? { id, timestamp: String(Math.floor(Date.now() / 1000)), type: 'interactive', from: phone, interactive: { type: 'nfm_reply', nfm_reply: { name: 'flow', body: 'Sent', response_json: JSON.stringify(flow) } }, kapso: { direction: 'inbound', status: 'received' } }
    : buttonId
      ? { id, timestamp: String(Math.floor(Date.now() / 1000)), type: 'interactive', from: phone, interactive: { type: 'button_reply', button_reply: { id: buttonId, title: text } }, kapso: { direction: 'inbound', status: 'received', content: text } }
      : { id, timestamp: String(Math.floor(Date.now() / 1000)), type: 'text', from: phone, text: { body: text }, kapso: { direction: 'inbound', status: 'received', has_media: false, content: text } };
  return { message, conversation: { id: `conv_${phone}`, phone_number: phone, contact_name: profileName, phone_number_id: config.kapsoPhoneNumberId || 'demo' }, is_new_conversation: false, phone_number_id: config.kapsoPhoneNumberId || 'demo' };
}

// Création du premier compte entreprise depuis les variables d'environnement
// (ADMIN_EMAIL, ADMIN_PASSWORD, COMPANY_NAME, OWNER_PHONE). Sans effet si le compte existe déjà.
async function bootstrapAdmin() {
  const email = (process.env.ADMIN_EMAIL || '').trim();
  const password = (process.env.ADMIN_PASSWORD || '').trim();
  if (!email || !password) return;
  if (password.length < 10) return console.error('[admin] ADMIN_PASSWORD trop court (10 caractères minimum), compte non créé');
  // Compte existant : ADMIN_PASSWORD fait foi. Changer la variable sur Railway réinitialise le mot de passe.
  const existing = await one('select id, admin_password_hash from companies where lower(admin_email)=lower($1)', [email]);
  if (existing) {
    if (!checkPassword(password, existing.admin_password_hash)) {
      await query('update companies set admin_password_hash=$2 where id=$1', [existing.id, hashPassword(password)]);
      console.log('[admin] mot de passe mis à jour depuis ADMIN_PASSWORD');
    }
    return;
  }
  const phones = (process.env.OWNER_PHONE || '').split(',').map((p) => p.replace(/[^0-9]/g, '')).filter(Boolean);
  await query(`insert into companies (name, admin_email, admin_password_hash, owner_phones) values ($1,$2,$3,$4)`, [
    (process.env.COMPANY_NAME || 'Mon entreprise').trim(),
    email,
    hashPassword(password),
    phones,
  ]);
  console.log('[admin] compte entreprise créé');
}

export async function start() {
  await initDb();
  if (config.demoMode) {
    const { seedDemo } = await import('../scripts/seed-demo.js');
    await seedDemo();
  }
  await bootstrapAdmin();
  if (process.env.DEMO_VERBATIMS_FOR) {
    const { seedDemoVerbatims } = await import('../scripts/demo-verbatims/index.js');
    await seedDemoVerbatims(process.env.DEMO_VERBATIMS_FOR).catch((e) => console.error('[démo] chargement :', e.message));
  }
  // reprise des webhooks enregistrés mais non traités (ex : redémarrage)
  for (const e of await query(`select id, payload from webhook_events where status='pending' order by created_at`)) {
    const p = typeof e.payload === 'string' ? JSON.parse(e.payload) : e.payload;
    await processEvent(e.id, p.event, p.payload);
  }
  startJobs();
  const app = createApp();
  return app.listen(config.port, () => {
    console.log(`Démo LEMO sur ${config.publicUrl}  |  base: ${dbKind()}  |  IA: ${llmMode()}  |  WhatsApp: ${kapsoLive() ? 'Kapso' : 'simulé'}`);
  });
}

export { drainQueues };

if (import.meta.url === `file://${process.argv[1]}`) start();
