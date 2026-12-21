// Test de bout en bout : webhooks signés Kapso -> conversation -> analyse -> CRM -> bilan.
// Tourne sans aucun compte : base en mémoire, WhatsApp et IA simulés.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

process.env.LOCAL_DB_PATH = 'memory://';
process.env.KAPSO_WEBHOOK_SECRET = 'test-secret-0123456789abcdef0123456789';
process.env.APP_SECRET = 'test-app-secret-0123456789abcdef0123456789';
process.env.DEMO_MODE = 'true';
process.env.ONBOARDING_PAUSE_MS = '0';
delete process.env.KAPSO_API_KEY;
delete process.env.ANTHROPIC_API_KEY;
delete process.env.DATABASE_URL;

const { initDb, query, one, closeDb } = await import('../src/db.js');
const { createApp, receiveWebhook, fakeInbound, hashPassword } = await import('../src/server.js');
const { sign } = await import('../src/kapso.js');
const { phoneHash, drainQueues } = await import('../src/conversation.js');
const { runMaintenance } = await import('../src/jobs.js');
const { config } = await import('../src/config.js');

const OWNER = '33611111111';
let server;
let base;
let company;

async function deliver(payload, { key = crypto.randomUUID(), event = 'whatsapp.message.received' } = {}) {
  const body = Buffer.from(JSON.stringify(payload));
  const r = await receiveWebhook(body, { 'x-webhook-signature': sign(body), 'x-webhook-event': event, 'x-idempotency-key': key });
  await r.done;
  await drainQueues();
  return r;
}
const say = (phone, text, opts = {}) => deliver(fakeInbound({ phone, text, ...opts }));
const lastOut = async (phone) => (await one(`select body from messages where phone_hash=$1 and direction='out' order by seq desc limit 1`, [phoneHash(phone)]))?.body;

before(async () => {
  await initDb();
  company = await one(
    `insert into companies (name, admin_email, admin_password_hash, owner_phones) values ('Hôtel Test','a@test.fr',$1,$2) returning *`,
    [hashPassword('motdepasse-test'), [OWNER]],
  );
  await query(`insert into companies (name, admin_email, admin_password_hash) values ('Autre','b@test.fr',$1)`, [hashPassword('motdepasse-autre')]);
  server = createApp().listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  server.close();
  await closeDb();
});

test('webhook : signature invalide refusée, valide acceptée', async () => {
  const body = JSON.stringify(fakeInbound({ phone: '33699999999', text: 'hello' }));
  let r = await fetch(`${base}/webhooks/kapso`, { method: 'POST', body, headers: { 'Content-Type': 'application/json', 'X-Webhook-Signature': 'a'.repeat(64) } });
  assert.equal(r.status, 401);
  r = await fetch(`${base}/webhooks/kapso`, { method: 'POST', body, headers: { 'Content-Type': 'application/json', 'X-Webhook-Signature': sign(Buffer.from(body)), 'X-Webhook-Event': 'whatsapp.message.received', 'X-Idempotency-Key': 'k-sig' } });
  assert.equal(r.status, 200);
});

let collection;
test('dirigeant : création de collecte par WhatsApp', async () => {
  await say(OWNER, 'Je veux savoir ce que mes clients ont pensé de leur séjour.');
  collection = await one('select * from collections where company_id=$1', [company.id]);
  assert.ok(collection, 'collecte créée');
  assert.match(collection.code, /^LEMO-[A-Z0-9]{4}$/);
  const out = await lastOut(OWNER);
  assert.ok(out.includes(`https://wa.me/`) && out.includes(collection.code), 'lien wa.me renvoyé');
});

test('client : parcours complet texte + relance + vocal', async () => {
  const P = '33622222222';
  await say(P, `Bonjour, je souhaite donner mon avis (${collection.code})`);
  assert.match(await lastOut(P), /assistant de \*Hôtel Test\*.*Acceptez-vous/s);
  await deliver(fakeInbound({ phone: P, text: "Oui, j'accepte", buttonId: 'consent_yes' }));
  assert.match(await lastOut(P), new RegExp(collection.question.slice(0, 20)));
  await say(P, 'Plutôt bien');
  const s1 = await one('select * from sessions where phone_hash=$1', [phoneHash(P)]);
  assert.equal(s1.state, 'awaiting_followup');
  await say(P, "L'accueil était super mais la chambre était bruyante et le petit-déjeuner décevant, il faudrait plus de choix.", { audio: true });
  assert.match(await lastOut(P), /Merci beaucoup/);
  const s2 = await one('select * from sessions where id=$1', [s1.id]);
  assert.equal(s2.state, 'done');
  assert.equal(s2.phone, null, 'numéro effacé après la conversation');
  const f = await one('select * from feedbacks where session_id=$1', [s1.id]);
  assert.ok(f.verbatim.includes('Plutôt bien') && f.verbatim.includes('bruyante'));
  assert.ok(f.transcript.includes('bruyante'), 'transcription conservée');
  const a = typeof f.analysis === 'string' ? JSON.parse(f.analysis) : f.analysis;
  for (const k of ['summary', 'emotion', 'tone', 'topics', 'positives', 'irritants', 'suggestions', 'urgency']) assert.ok(k in a, k);
});

test('anti-doublon : même clé webhook et même message WhatsApp traités une seule fois', async () => {
  const P = '33633333333';
  const payload = fakeInbound({ phone: P, text: `Avis (${collection.code})` });
  await deliver(payload, { key: 'same-key' });
  const r = await deliver(payload, { key: 'same-key' });
  assert.equal(r.duplicate, true);
  await deliver(payload, { key: 'other-key' }); // Meta peut renvoyer le même message avec une autre livraison
  const n = await one(`select count(*)::int as n from messages where phone_hash=$1 and direction='in'`, [phoneHash(P)]);
  assert.equal(n.n, 1);
  const sessions = await one(`select count(*)::int as n from sessions where phone_hash=$1`, [phoneHash(P)]);
  assert.equal(sessions.n, 1);
});

test('messages sortants ignorés (jamais confondus avec des réponses client)', async () => {
  const p = fakeInbound({ phone: '33644444444', text: 'echo' });
  p.message.kapso.direction = 'outbound';
  await deliver(p, { event: 'whatsapp.message.received' });
  const n = await one(`select count(*)::int as n from messages where phone_hash=$1`, [phoneHash('33644444444')]);
  assert.equal(n.n, 0);
});

test('clients simultanés sur le même lien : réponses séparées', async () => {
  const phones = ['33650000001', '33650000002', '33650000003', '33650000004'];
  const step = (fn) => Promise.all(phones.map(fn));
  await step((p) => say(p, `Bonjour (${collection.code})`));
  await step((p) => say(p, 'oui'));
  await step((p, i) => say(p, `Séjour numéro ${i} : le personnel était très accueillant et la chambre propre, mais le parking était trop cher pour nous cette fois-ci.`));
  for (const [i, p] of phones.entries()) {
    const f = await one(`select f.verbatim from feedbacks f join sessions s on s.id=f.session_id where s.phone_hash=$1`, [phoneHash(p)]);
    assert.ok(f, `retour du client ${i}`);
    assert.ok(f.verbatim.includes(`numéro ${i}`) && !phones.some((_, j) => j !== i && f.verbatim.includes(`numéro ${j}`)), 'pas de mélange');
  }
});

test('STOP : désabonnement, suppression des réponses en cours, silence ensuite', async () => {
  const P = '33655555555';
  await say(P, `Avis (${collection.code})`);
  await say(P, 'oui');
  await say(P, 'STOP');
  assert.ok(await one('select 1 from opt_outs where phone_hash=$1', [phoneHash(P)]));
  const s = await one('select * from sessions where phone_hash=$1', [phoneHash(P)]);
  assert.equal(s.state, 'opted_out');
  assert.equal(s.phone, null);
  const before = await one(`select count(*)::int as n from messages where phone_hash=$1 and direction='out'`, [phoneHash(P)]);
  await say(P, 'coucou');
  const afterN = await one(`select count(*)::int as n from messages where phone_hash=$1 and direction='out'`, [phoneHash(P)]);
  assert.equal(afterN.n, before.n, 'aucune réponse après STOP');
});

test('refus du consentement : rien de conservé', async () => {
  const P = '33656565656';
  await say(P, `Avis (${collection.code})`);
  await deliver(fakeInbound({ phone: P, text: 'Non merci', buttonId: 'consent_no' }));
  const s = await one('select * from sessions where phone_hash=$1', [phoneHash(P)]);
  assert.equal(s.state, 'declined');
  const n = await one(`select count(*)::int as n from messages where session_id=$1 and direction='in'`, [s.id]);
  assert.equal(n.n, 0);
});

test('bilan WhatsApp : seuil de confidentialité puis synthèse', async () => {
  await query('update companies set privacy_threshold=10 where id=$1', [company.id]);
  await say(OWNER, 'Fais-moi le bilan de ma collecte');
  assert.match(await lastOut(OWNER), /à partir de 10 répondants/);
  await query('update companies set privacy_threshold=5 where id=$1', [company.id]);
  await say(OWNER, 'Fais-moi le bilan de ma collecte');
  const out = await lastOut(OWNER);
  assert.match(out, /Participants : 5/);
  assert.match(out, /Problèmes principaux/);
  assert.match(out, /Actions recommandées/);
  assert.ok(!out.includes('numéro 1'), 'pas de verbatim dans la synthèse');
});

test('garde-fou : numéros hors liste de test ignorés', async () => {
  config.allowedNumbers.push(OWNER);
  await say('33677777777', `Avis (${collection.code})`);
  config.allowedNumbers.length = 0;
  assert.equal(await one('select 1 from sessions where phone_hash=$1', [phoneHash('33677777777')]), null);
});

test('CRM : connexion, données visibles, cloisonnement entre entreprises', async () => {
  const login = async (email, password) => {
    const r = await fetch(`${base}/login`, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ email, password }) });
    return r.headers.get('set-cookie')?.split(';')[0];
  };
  assert.equal(await fetch(`${base}/`, { redirect: 'manual' }).then((r) => r.status), 302);
  assert.equal(await login('a@test.fr', 'mauvais'), undefined);
  const ca = await login('a@test.fr', 'motdepasse-test');
  const page = await fetch(`${base}/collections/${collection.id}`, { headers: { cookie: ca } }).then((r) => r.text());
  assert.match(page, /Réponses<\/div><div class="kpi">5/);
  assert.match(page, /bruyante/);
  const qr = await fetch(`${base}/collections/${collection.id}/qr.png`, { headers: { cookie: ca } });
  assert.equal(qr.headers.get('content-type'), 'image/png');
  const cb = await login('b@test.fr', 'motdepasse-autre');
  assert.equal(await fetch(`${base}/collections/${collection.id}`, { headers: { cookie: cb } }).then((r) => r.status), 404);
  // Accès supplémentaire : mêmes données que l'admin principal
  await query(`insert into company_logins (company_id, email, password_hash) values ($1,'equipe@test.fr',$2)`, [collection.company_id, hashPassword('equipe-motdepasse')]);
  assert.equal(await login('equipe@test.fr', 'mauvais'), undefined);
  const ce = await login('equipe@test.fr', 'equipe-motdepasse');
  assert.match(await fetch(`${base}/collections/${collection.id}`, { headers: { cookie: ce } }).then((r) => r.text()), /bruyante/);
});

test('maintenance : purge selon la durée de conservation', async () => {
  await query(`update sessions set created_at = now() - interval '100 days' where collection_id=$1`, [collection.id]);
  await runMaintenance();
  const n = await one('select count(*)::int as n from feedbacks where collection_id=$1', [collection.id]);
  assert.equal(n.n, 0);
});

// ================= Parcours alertes remontées =================
const { runAlerts, parisNow, addDays } = await import('../src/alerts.js');
const { createCollection } = await import('../src/conversation.js');

test('alertes : inscription, questions, info du matin, retour de fin de journée, fin', async () => {
  const col = await createCollection(company.id, 'votre journée de ski', "Comment s'est passée votre journée de ski ?", 'alerts');
  const P = '33688888888';
  const today = parisNow().date;
  const d1 = addDays(today, 1);

  await say(P, `Bonjour, je veux recevoir les infos remontées (${col.code})`);
  assert.match(await lastOut(P), /chaque matin.*Acceptez-vous/s);
  await deliver(fakeInbound({ phone: P, text: "Oui, j'accepte", buttonId: 'alert_yes' }));
  assert.match(await lastOut(P), /Quel domaine/);
  await deliver(fakeInbound({ phone: P, text: 'Brévent – Flégère', buttonId: 'dom:brevent-flegere' }));
  assert.match(await lastOut(P), /Pour quels jours/);
  await say(P, 'demain');
  let sub = await one('select * from subscriptions where phone_hash=$1', [phoneHash(P)]);
  assert.equal(sub.state, 'active');
  assert.deepEqual(sub.days, [d1]);

  await say(P, 'Est-ce que le téléphérique du Brévent est ouvert demain ?');
  await say(P, 'Combien coûte le forfait journée ?');
  const qs = await query('select topic, answerable from questions where collection_id=$1 order by created_at', [col.id]);
  assert.equal(qs.length, 2);
  assert.equal(qs[0].topic, 'ouverture_remontees');
  assert.equal(qs[1].answerable, false, 'question sans réponse repérée');
  assert.match(await lastOut(P), /Données de démonstration/);

  let r = await runAlerts({ date: d1, hour: 9 });
  assert.equal(r.morning, 1);
  assert.match(await lastOut(P), /Brévent – Flégère.*Ouvert/s);
  r = await runAlerts({ date: d1, hour: 10 });
  assert.equal(r.morning, 0, 'pas de doublon');

  r = await runAlerts({ date: d1, hour: 16 });
  assert.equal(r.eod, 1);
  assert.match(await lastOut(P), /Comment s'est passée votre journée/);
  await say(P, "Super journée, la neige était top mais énorme attente au téléphérique du Brévent le matin, il faudrait plus de cabines.");
  const f = await one('select * from feedbacks where collection_id=$1', [col.id]);
  assert.ok(f && f.verbatim.includes('attente'), 'retour de fin de journée analysé');

  r = await runAlerts({ date: addDays(d1, 1), hour: 9 });
  sub = await one('select * from subscriptions where id=$1', [sub.id]);
  assert.equal(sub.state, 'ended');
  assert.equal(sub.phone, null, 'numéro effacé après le dernier jour');
});

test('alertes : fenêtre WhatsApp fermée = pas d’envoi libre', async () => {
  const col = await one(`select * from collections where kind='alerts' limit 1`);
  const P = '33689999999';
  const d3 = addDays(parisNow().date, 3);
  await say(P, `Infos (${col.code})`);
  await say(P, 'oui');
  await say(P, 'Les Houches');
  await deliver(fakeInbound({ phone: P, text: 'J+3', buttonId: `days:${d3}` }));
  await query(`update messages set created_at = now() - interval '3 days' where phone_hash=$1`, [phoneHash(P)]);
  const before = await one(`select count(*)::int as n from messages where phone_hash=$1 and direction='out'`, [phoneHash(P)]);
  await runAlerts({ date: d3, hour: 8 });
  const after = await one(`select count(*)::int as n from messages where phone_hash=$1 and direction='out'`, [phoneHash(P)]);
  assert.equal(after.n, before.n);
  const sub = await one('select skipped_window from subscriptions where phone_hash=$1', [phoneHash(P)]);
  assert.equal(sub.skipped_window, 1);
});

test('alertes : le dirigeant abonné garde ses commandes, STOP résilie', async () => {
  const col = await one(`select * from collections where kind='alerts' limit 1`);
  await say(OWNER, `Infos (${col.code})`);
  await say(OWNER, 'oui');
  await say(OWNER, 'Grands Montets');
  await say(OWNER, 'les 3 prochains jours');
  const sub = await one(`select * from subscriptions where phone_hash=$1 and state='active'`, [phoneHash(OWNER)]);
  assert.equal(sub.days.length, 3);
  await say(OWNER, 'Fais-moi le bilan de ma collecte');
  assert.match(await lastOut(OWNER), /Bilan/);
  await say(OWNER, 'Il y a des navettes entre les domaines ?');
  assert.match(await lastOut(OWNER), /Données de démonstration/);
  await say(OWNER, 'STOP');
  assert.equal((await one('select state from subscriptions where id=$1', [sub.id])).state, 'opted_out');
});

test('alertes : un retour spontané est enregistré comme retour, pas comme question', async () => {
  const col = await one(`select * from collections where kind='alerts' limit 1`);
  const P = '33687777777';
  await say(P, `Infos (${col.code})`);
  await say(P, 'oui');
  await say(P, 'Grands Montets');
  await say(P, 'demain');
  const before = await one('select count(*)::int as n from feedbacks where collection_id=$1', [col.id]);
  await say(P, "Beaucoup trop d'attente à Lognan ce matin, c'était vraiment pénible.", { audio: true });
  const after = await one('select count(*)::int as n from feedbacks where collection_id=$1', [col.id]);
  assert.equal(after.n, before.n + 1);
  assert.match(await lastOut(P), /transmis à l'équipe/);
  assert.equal(await one(`select 1 from questions where question like 'Beaucoup trop%'`), null);
});

test('lien d’inscription configurable : ATMB, 3 questions au départ, infos du jour', async () => {
  const { presetConfig } = await import('../src/optins.js');
  const { addDailyInfo } = await import('../src/alerts.js');
  const cfg = presetConfig('atmb_trafic');
  const col = await createCollection(company.id, cfg.title, cfg.eod_question, 'alerts', cfg);
  const P = '33686666666';
  const d1 = addDays(parisNow().date, 1);

  await say(P, `Bonjour, je veux recevoir les infos (${col.code})`);
  assert.match(await lastOut(P), /info trafic.*Acceptez-vous/s);
  await say(P, 'oui');
  assert.match(await lastOut(P), /Quel itinéraire/);
  await deliver(fakeInbound({ phone: P, text: 'Tunnel du Mont-Blanc', buttonId: 'opt:tunnel' }));
  assert.match(await lastOut(P), /Quelles infos.*1\. Fermetures/s);
  await say(P, '1 et 2');
  assert.match(await lastOut(P), /Pour quels jours/);
  await say(P, 'demain');
  const sub = await one('select * from subscriptions where phone_hash=$1', [phoneHash(P)]);
  assert.equal(sub.state, 'active');
  assert.deepEqual(sub.choices, { route: 'tunnel', alerts: ['fermetures', 'attente'], days: [d1] });
  assert.match(await lastOut(P), /Tunnel du Mont-Blanc · Fermetures et coupures, Temps d'attente/);

  await addDailyInfo(col.id, d1, 'Convoi exceptionnel à 14h, prévoir 30 min d’attente');
  const r = await runAlerts({ date: d1, hour: 7 });
  assert.equal(r.morning, 1);
  const morning = await lastOut(P);
  assert.match(morning, /Tunnel du Mont-Blanc/);
  assert.match(morning, /Attente au tunnel/);
  assert.doesNotMatch(morning, /Travaux/, 'seulement les infos choisies');
  assert.match(morning, /Convoi exceptionnel/);
  await runAlerts({ date: d1, hour: 16 });
  assert.doesNotMatch(await lastOut(P), /Bonsoir/, 'question de fin de journée à 18h pour ce lien, pas 16h');
  await runAlerts({ date: d1, hour: 18 });
  assert.match(await lastOut(P), /Comment s'est passé votre trajet/);
});

test('direction : un lecteur interroge les retours par WhatsApp, sans pouvoir créer de collecte', async () => {
  const READER = '33612121212';
  await query('update companies set reader_phones=$2 where id=$1', [company.id, [READER]]);
  await say(READER, "Est-ce qu'il y a eu des problèmes aujourd'hui à la Flégère ?");
  const out = await lastOut(READER);
  assert.match(out, /retour/);
  assert.match(out, /\d+ retour\(s\), \d+ question\(s\) · /);
  assert.doesNotMatch(out, /336\d{8}/, 'aucun numéro de téléphone');
  await say(READER, 'Je veux savoir ce que mes clients ont pensé du restaurant');
  assert.match(await lastOut(READER), /réservée au dirigeant/);
  const { gatherData } = await import('../src/insights.js');
  const d = await gatherData(company.id, 'today');
  assert.ok(d.text.includes('Brévent – Flégère'), 'les retours sont rattachés au domaine choisi');
});

test('dirigeant abonné : les questions sur les retours vont à l’analyse, les questions pratiques à l’assistant', async () => {
  const col = await one(`select * from collections where kind='alerts' and config is null limit 1`);
  await say(OWNER, `Infos (${col.code})`);
  await say(OWNER, 'oui');
  await say(OWNER, 'Grands Montets');
  await say(OWNER, 'demain');
  await say(OWNER, "Est-ce qu'il y a eu des problèmes signalés cette semaine ?");
  assert.match(await lastOut(OWNER), /\d+ retour\(s\), \d+ question\(s\) · /);
  await say(OWNER, 'Il y a des navettes entre les domaines ?');
  assert.match(await lastOut(OWNER), /Données de démonstration/);
});

test('réactions : emoji adapté au contenu, jamais de sourire sur un problème', async () => {
  const { reactionFor } = await import('../src/conversation.js');
  assert.equal(reactionFor('Quelle neige ce matin, de la poudreuse partout'), '❄️');
  assert.equal(reactionFor('Pas de neige et une attente énorme, très déçu'), '🙏');
  assert.equal(reactionFor('Merci pour tout, super journée'), '😊');
  assert.equal(reactionFor('Grand beau sur les pistes'), '☀️');
  assert.equal(reactionFor('Le téléphérique est fermé à cause du vent ?'), '🙏');
  assert.equal(reactionFor('Bonjour'), '👋');
  assert.equal(reactionFor('Hey LEMO !'), '👋');
  assert.equal(reactionFor('Quelle heure ?'), '👍');
});

test('invitation : page minimale, relance, synthèse en deux parties, 5 invitations à transférer', async () => {
  const page = await fetch(`${base}/i`).then((r) => r.text());
  assert.match(page, /og:title" content="Florio vous invite sur LEMO"/);
  assert.match(page, /og:description" content="Une invitation privée d’un membre LEMO\. Vivez/);
  assert.match(page, /og:image" content="[^"]+\/public\/lemo-thumb\.png\?v=\w+"/);
  assert.match(page, /og:image:width" content="200"/);
  assert.match(page, />Bienvenue, Florio<br>vous invite sur LEMO\.<\/h1>/);
  assert.match(page, />Commencer</);
  assert.match(page, /placeholder="Votre prénom"/);
  assert.doesNotMatch(page, /Confidentialité|lemohq|\bton\b|\bt'invite/i);
  const js = await fetch(`${base}/public/invite.js`).then((r) => r.text());
  assert.match(js, /Hey LEMO, c'est /, 'message prérempli reconnu par LEMO');
  const thumb = await fetch(`${base}/public/lemo-thumb.png`);
  assert.equal(thumb.headers.get('content-type'), 'image/png');
  await fetch(`${base}/i/evt?k=continue`, { method: 'POST' });

  const P = '33688881111';
  const outsOf = async (phone) => (await query(`select body from messages where phone_hash=$1 and direction='out' order by seq`, [phoneHash(phone)])).map((r) => r.body);
  await say(P, "Hey LEMO, c'est florio !");
  let outs = await outsOf(P);
  assert.equal(outs.length, 4, 'trois messages d’accueil puis le choix du secteur');
  assert.match(outs[0], /^Bonjour Florio\. Je suis LEMO/);
  assert.match(outs[1], /Vous disposez de 5 invitations, débloquées après votre première expérience/);
  assert.match(outs[2], /Le plus simple pour comprendre.*confidentielles\. Seul Florio, le fondateur, pourra vous recontacter\. Écrivez STOP/);
  assert.doesNotMatch(outs[2], /lit|lire|accès/);
  assert.equal(outs[3], 'Pour que la démo vous parle, vous l’imaginez plutôt pour :\n[Expérience client] [Collaborateurs] [Comité de direction]'.split('\n')[0]);
  // Secteur en une touche : la question du moment s'adapte
  await say(P, 'Expérience client', { buttonId: 'sector_client' });
  assert.match(await lastOut(P), /^Pouvez-vous me décrire un moment marquant vécu récemment en tant que client/);
  assert.equal((await one('select sector from members where phone_hash=$1', [phoneHash(P)])).sector, 'client');

  // Événement marquant -> relance
  await say(P, "Ce midi, déjeuner avec un client important dans une brasserie bondée : l'ambiance était tendue au début, on attendait les plats depuis longtemps, puis tout s'est détendu.");
  assert.match(await lastOut(P), /\?/);
  let m = await one('select * from members where phone_hash=$1', [phoneHash(P)]);
  assert.equal(m.first_name, 'Florio');
  assert.equal(m.state, 'awaiting_blindspot');

  // Relance -> synthèse « Vu par LEMO » / « Enquête de satisfaction · J+4 », puis les invitations
  await say(P, "Quand il a reconnu que notre proposition l'avait surpris, tout s'est détendu.");
  m = await one('select * from members where phone_hash=$1', [phoneHash(P)]);
  assert.equal(m.state, 'experienced');
  assert.equal(m.invites_total, 5);
  assert.match(m.invite_code, /^[A-Z0-9]{6}$/);
  outs = await outsOf(P);
  assert.equal(outs.length, 8, 'synthèse puis invitations, sans image');
  assert.ok(!outs.some((b) => /^\[image\]/.test(b)), 'ni courbe ni vue dirigeant');
  const synth = outs[6];
  assert.match(synth, /^\*Vu par LEMO, à chaud\*\n\*Ressenti :\* /);
  assert.match(synth, /\n\n\*Réponse probable à une enquête de satisfaction, à J\+4\*\nIl aurait fallu retrouver le mail.*Réponse type : \*7\/10\*, « Bien, rien à signaler\. »/);
  assert.match(synth, /\n\n\*La différence\*\nVous avez raconté ce moment à chaud.*WhatsApp.*le moment le plus fort et la fin/);
  assert.doesNotMatch(synth, /plus riche|[—–]/);
  const invite = outs[7];
  // Option B seule désormais : « Créer ma campagne », pour une ou plusieurs personnes (5 au maximum)
  assert.equal(m.variant, 'B');
  assert.match(invite, /^Merci Florio\. Vos 5 invitations sont débloquées\.\n\nUtilisez-les pour lancer votre propre campagne : .*une ou plusieurs personnes de votre choix \(5 au maximum\)/);
  // Le lien d'invitation suivi (/go/i) reste disponible dans le message de fin de démo
  const BROWSER = { 'user-agent': 'Mozilla/5.0 (iPhone) Safari' };
  const go = `${base}/go/i/${m.invite_code}`;
  const click = await fetch(go, { redirect: 'manual', headers: BROWSER });
  assert.equal(click.status, 302);
  const share = decodeURIComponent(click.headers.get('location').match(/^https:\/\/wa\.me\/\?text=(.+)$/)[1]);
  assert.match(share, new RegExp(`^Je vous invite sur LEMO.*/i/${m.invite_code}$`));
  await fetch(go, { redirect: 'manual', headers: { 'user-agent': 'WhatsApp/2.24.1 A' } });
  assert.equal((await one(`select count(*)::int as n from ab_events where member_id=$1 and kind='cta_click'`, [m.id])).n, 1, 'le robot d’aperçu ne compte pas');
  assert.ok(!(await outsOf('33699990000')).length, 'plus d’alerte « nouvel early adopter »');

  // Réponse trop courte : LEMO le dit, analyse un exemple universel
  const T = '33655554444';
  await say(T, "Hey LEMO, c'est Léa !");
  await say(T, 'Un café.');
  assert.match(await lastOut(T), /^Pour que la démo vous parle/, 'pas de secteur choisi : on repose la question');
  await say(T, 'Collaborateurs', { buttonId: 'sector_collaborateurs' });
  assert.match(await lastOut(T), /journée de travail/);
  await say(T, 'Un café.');
  await say(T, 'Bien.');
  const t = await outsOf(T);
  assert.match(t[t.length - 3], /^J'ai très peu d'informations sur votre moment\. Pour vous montrer ce que LEMO capte, prenons un exemple :\n\n_« .+ »_$/);
  assert.match(t[t.length - 2], /^\*Vu par LEMO, à chaud\*/);

  // Lien personnel : « Florio t'invite sur LEMO », puis l'invité est rattaché à Florio
  const mine = await fetch(`${base}/i/${m.invite_code}`).then((r) => r.text());
  assert.match(mine, /og:title" content="Florio vous invite sur LEMO"/);
  assert.match(mine, new RegExp(`"code":"${m.invite_code}"`));
  const G = '33677770000';
  await say(G, `Hey LEMO, c'est Marc ! (invitation ${m.invite_code})`);
  const guest = await one('select * from members where phone_hash=$1', [phoneHash(G)]);
  assert.equal(guest.invited_by, m.id);
  assert.equal(guest.first_name, 'Marc');
  const marcPage = await fetch(`${base}/i/${(await one('select invite_code from members where id=$1', [m.id])).invite_code}`).then((r) => r.text());
  assert.match(marcPage, /Bienvenue, Florio/);

  // STOP : plus de contact, réponses effacées, plus de bouton « Écrire »
  await say(T, 'STOP');
  assert.match(await lastOut(T), /^C'est noté : vous ne recevrez plus de messages de LEMO/);
  const stopped = await one('select * from members where phone_hash=$1', [phoneHash(T)]);
  assert.ok(stopped.opted_out_at);
  assert.equal(stopped.phone, null);
  assert.equal(stopped.experience, null);

  // CRM : entonnoir et fiche avec bouton « Écrire »
  const cookie = (await fetch(`${base}/login`, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ email: 'a@test.fr', password: 'motdepasse-test' }) })).headers.get('set-cookie').split(';')[0];
  const login = await fetch(`${base}/login`, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ email: 'a@test.fr', password: 'motdepasse-test' }) });
  assert.equal(login.headers.get('location'), '/prospection', 'on arrive sur la Prospection (plus de Homepage)');
  assert.equal((await fetch(`${base}/`, { redirect: 'manual', headers: { cookie } })).headers.get('location'), '/prospection');
  const crm = await fetch(`${base}/prospection`, { headers: { cookie } }).then((r) => r.text());
  assert.match(crm, /<h1>Prospection<\/h1>/);
  assert.match(crm, /<b>Des inconnus\.<\/b>/);
  assert.doesNotMatch(crm, /Homepage/);
  assert.match((await fetch(`${base}/early-adopters`, { redirect: 'manual', headers: { cookie } })).headers.get('location'), /^\/prospection/);
  assert.match(crm, /<h1>Prospection<\/h1>/);
  assert.doesNotMatch(crm, /Du lien aux retours/);
  assert.match(crm, /Lien utilisé par Florio/);
  assert.doesNotMatch(crm, /Collectes/);
  assert.match(crm, /href="\/settings">.*Réglages<\/a>/s);
  assert.match(crm, /href="\/logout"/);
  assert.match(crm, /wa\.me\/33688881111\?text=Bonjour%20Florio%2C%20je%20suis%20Florio%2C%20fondateur%20de%20LEMO%2C%20l%E2%80%99outil%20d%E2%80%99analyse%20%C3%A9motionnelle\.%20Merci%20d%E2%80%99avoir%20pris%20le%20temps[^"]*quinzaine%20de%20minutes/, 'Florio est à recontacter, avec son message prêt');
  assert.match(crm, /<div class="lbl">Son moment<\/div>/);
  // Invitations : on peut toujours en ajouter (route conservée)
  const florioId = (await one('select id from members where phone_hash=$1', [phoneHash(P)])).id;
  const add = await fetch(`${base}/early-adopters/${florioId}/invites`, { method: 'POST', redirect: 'manual', headers: { cookie, 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'add=5' });
  assert.equal(add.status, 303);
  assert.equal((await one('select invites_total from members where id=$1', [florioId])).invites_total, 10);
  assert.equal((await fetch(`${base}/early-adopters/${florioId}/invites`, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'add=5' })).status, 302, 'réservé au compte connecté');

  // Réglages : e-mail d'alerte et numéro
  const st = await fetch(`${base}/settings`, { method: 'POST', redirect: 'manual', headers: { cookie, 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'alert_email=alerte%40exemple.fr&owner_phone=33611111111' });
  assert.equal(st.headers.get('location'), '/settings?saved=1');
  const settings = await fetch(`${base}/settings`, { headers: { cookie } }).then((r) => r.text());
  assert.match(settings, /value="alerte@exemple\.fr"/);
  assert.match(settings, /Enregistré|E-mail d’alerte/);
  const arch = await fetch(`${base}/architecture`, { headers: { cookie } }).then((r) => r.text());
  assert.match(arch, /<h1>Architecture<\/h1>/);
  assert.match(arch, /class="lane p"/);
  assert.match(arch, /class="lane r"/);
  assert.match(arch, /href="\/architecture"/);
  assert.match(arch, /Comité de direction/);

  // Connexion aux couleurs de LEMO
  const loginPage = await fetch(`${base}/login`).then((r) => r.text());
  assert.match(loginPage, /<title>Connexion · Démo LEMO<\/title>/);
  assert.match(loginPage, /<svg[^>]*viewBox="11.5 132.5 355.5 111.3"/);
  assert.match(loginPage, /placeholder="E-mail"/);
  assert.match(loginPage, /<link rel="apple-touch-icon" sizes="180x180" href="\/public\/apple-touch-icon\.png">/);
  assert.equal((await fetch(`${base}/public/apple-touch-icon.png`)).headers.get('content-type'), 'image/png');
  assert.match(await fetch(`${base}/public/manifest.webmanifest`).then((r) => r.text()), /"start_url": "\/prospection"/);

  // Après « Envoyer depuis mon WhatsApp » : passe dans « Contactés »
  const florio = await one('select id from members where phone_hash=$1', [phoneHash(P)]);
  assert.equal((await fetch(`${base}/early-adopters/${florio.id}/contacted`, { method: 'POST', headers: { cookie } })).status, 204);
  assert.doesNotMatch(await fetch(`${base}/prospection`, { headers: { cookie } }).then((r) => r.text()), /data-phone="33688881111"/);
  const done = await fetch(`${base}/prospection?f=done`, { headers: { cookie } }).then((r) => r.text());
  assert.match(done, /<div class="nm">Florio<\/div>/);
  assert.match(done, /<i style="[^"]*"><\/i>Contacté<\/span>/);
  const all = await fetch(`${base}/prospection?f=all`, { headers: { cookie } }).then((r) => r.text());
  assert.match(all, /A écrit STOP/);
  assert.doesNotMatch(all, /data-phone="33655554444"/);
  assert.equal((await fetch(`${base}/early-adopters/${florio.id}/contacted`, { method: 'POST', redirect: 'manual' })).status, 302, 'réservé au compte connecté');
});

test('citation : affichée seulement si elle existe mot pour mot', async () => {
  const { verifiedQuote } = await import('../src/onboarding.js');
  assert.equal(verifiedQuote('tout s’est détendu', "Puis tout s'est détendu."), 'tout s’est détendu');
  assert.equal(verifiedQuote('une phrase inventée', 'Rien à voir.'), null);
});

test('rédaction : aucun tiret long ni moyen dans les textes générés', async () => {
  const { noDashes } = await import('../src/llm.js');
  assert.deepEqual(noDashes({ a: 'Ressenti — attente', b: ['x – y'], c: 3 }), { a: 'Ressenti, attente', b: ['x, y'], c: 3 });
});

test('alerte au fondateur : notification push sans aucun détail confié', async () => {
  const { notifyNewFeedback } = await import('../src/notify.js');
  const calls = [];
  const realFetch = globalThis.fetch;
  process.env.NTFY_TOPIC = 'lemo-test-topic';
  globalThis.fetch = async (url, init) => { calls.push({ url, body: JSON.parse(init.body) }); return { ok: true }; };
  try {
    assert.equal(await notifyNewFeedback({ firstName: 'Franz', inviter: 'Florio' }), 1);
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.NTFY_TOPIC;
  }
  assert.equal(calls[0].url, 'https://ntfy.sh/');
  assert.equal(calls[0].body.topic, 'lemo-test-topic');
  assert.match(calls[0].body.title, /Franz a terminé son parcours/);
  assert.match(calls[0].body.click, /\/prospection$/);
  // Relance : notification dès l'ouverture de la démo
  const { notifyDemoStarted } = await import('../src/notify.js');
  process.env.NTFY_TOPIC = 'lemo-test-topic';
  globalThis.fetch = async (url, init) => { calls.push({ url, body: JSON.parse(init.body) }); return { ok: true }; };
  try {
    assert.equal(await notifyDemoStarted({ firstName: 'Céline', org: 'ATMB' }), 1);
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.NTFY_TOPIC;
  }
  assert.match(calls[1].body.title, /Céline \(ATMB\) a commencé la démo/);
  assert.match(calls[1].body.click, /\/relances$/);
});

test('synthèse : trois lignes seulement, et transposition en entreprise pour un moment privé', async () => {
  const { synthesisMessage } = await import('../src/onboarding.js');
  const base = {
    lemo_lines: [
      { label: 'Ressenti', text: 'détente au début, agacement ensuite' },
      { label: 'Bascule', text: 'l’eau froide au bout de deux minutes' },
      { label: 'Angle mort', text: 'un hôtel ne saurait jamais que l’eau chaude manque' },
      { label: 'Détail', text: 'pression faible' },
    ],
    survey_score: 8, survey_comment: 'Chambre propre.', survey_lost: 'Le coup de froid aurait disparu.', quote: null,
  };
  const privateMoment = synthesisMessage({ ...base, business_context: 'à un hôtel ou un spa' });
  assert.match(privateMoment, /^_Votre moment est personnel\. Transposons-le à un hôtel ou un spa, là où une entreprise vend l'expérience\._\n\n\*Vu par LEMO, à chaud\*/);
  assert.doesNotMatch(privateMoment, /Détail/);
  assert.doesNotMatch(synthesisMessage({ ...base, business_context: null }), /Transposons/);
});

test('test A/B : variante B, de « Créer ma campagne » au retour reçu par le dirigeant', async () => {
  process.env.AB_FORCE = 'B';
  const L = '33622223333';
  const P1 = '33644445555';
  const outsOf = async (phone) => (await query(`select body from messages where phone_hash=$1 and direction='out' order by seq`, [phoneHash(phone)])).map((r) => r.body);
  try {
    await say(L, "Hey LEMO, c'est Mehdi !");
    await say(L, "Ce matin, réunion d'équipe tendue sur le planning de la saison : personne n'osait parler, puis une proposition a tout débloqué.");
    await say(L, "Quand Sarah a proposé de tester deux équipes, l'ambiance a changé d'un coup.");
  } finally {
    delete process.env.AB_FORCE;
  }
  let lm = await one('select * from members where phone_hash=$1', [phoneHash(L)]);
  assert.equal(lm.variant, 'B');
  assert.match(await lastOut(L), /^Merci Mehdi\. Vos 5 invitations sont débloquées\.\n\nUtilisez-les pour lancer votre propre campagne/);

  // Clic sur le bouton « Créer ma campagne », puis le sujet
  await say(L, 'Créer ma campagne', { buttonId: 'campaign_start' });
  assert.match(await lastOut(L), /Sur quel moment voulez-vous leur ressenti/);
  await say(L, "L'accueil de mes clients au restaurant ce midi");
  const ready = await lastOut(L);
  assert.match(ready, /^\*Votre campagne est prête\*\n\*Sujet :\* .+\n\*La question :\* « .+ »/);
  const c = await one('select * from campaigns where member_id=$1', [lm.id]);
  assert.match(ready, new RegExp(`\\[Envoyer la campagne\\] .*/go/c/${c.code}$`));
  assert.match(c.forward_message, new RegExp(`^Bonjour, c'est Mehdi\\. J'aimerais votre ressenti, à chaud.*sans votre numéro\\. Pour répondre : .*/c/${c.code}$`));

  // Le dirigeant transfère (clic suivi), le participant ouvre le lien puis WhatsApp
  const BROWSER = { 'user-agent': 'Mozilla/5.0 (iPhone) Safari' };
  const fwd = await fetch(`${base}/go/c/${c.code}`, { redirect: 'manual', headers: BROWSER });
  assert.equal(decodeURIComponent(fwd.headers.get('location').replace('https://wa.me/?text=', '')), c.forward_message);
  const landing = await fetch(`${base}/c/${c.code}`, { headers: BROWSER }).then((r) => r.text());
  assert.match(landing, /og:title" content="Mehdi vous demande votre avis"/);
  assert.match(landing, new RegExp(`Hey%20LEMO%2C%20je%20r%C3%A9ponds%20%C3%A0%20Mehdi%20\\(campagne%20${c.code}\\)`));

  // Le participant répond : présentation + question, relance, merci ; le dirigeant reçoit le retour
  await say(P1, `Hey LEMO, je réponds à Mehdi (campagne ${c.code})`);
  const p = await outsOf(P1);
  assert.match(p[0], /^Bonjour, je suis LEMO\. Mehdi aimerait votre ressenti, à chaud\. Votre réponse lui sera transmise, sans votre numéro\./);
  assert.equal(p[1], c.question);
  assert.equal((await one('select state from members where phone_hash=$1', [phoneHash(P1)])), null, 'un participant n’est pas inscrit comme early adopter');
  await say(P1, "On a attendu vingt minutes avant qu'on nous installe, personne ne nous a prévenus.");
  assert.match(await lastOut(P1), /\?/);
  await say(P1, "Le serveur s'est excusé en nous offrant le café, ça a tout rattrapé.");
  assert.match(await lastOut(P1), /^Merci, votre retour est transmis à Mehdi\. LEMO est en accès sur invitation/);
  const r = await one('select * from campaign_responses where phone_hash=$1', [phoneHash(P1)]);
  assert.equal(r.state, 'done');
  assert.equal(r.phone, null, 'numéro du participant effacé');
  const back = await lastOut(L);
  assert.match(back, /^\*Retour 1 · .+\*\n\*Ressenti :\* /);
  assert.doesNotMatch(back.split('\n').slice(1).join('\n'), /\b(tu|te|ton|ta|tes|t')\b/i, 'le dirigeant lit le retour de quelqu’un d’autre : jamais « tu »');

  // Après la démo : message de fin fixe (sans IA), deux sorties : inviter, ou parler à un référent
  await say(L, "Ok, très bien, j'ai vu les retours. Qu'est-ce que je fais maintenant ?");
  const end = await lastOut(L);
  assert.match(end, /^Votre démo LEMO est terminée, merci pour ces échanges\.\n\nPour aller plus loin :\n• inviter 5 personnes à vivre LEMO : .*\/go\/i\/[A-Z0-9]{6}\n• en savoir plus sur la mise en place de LEMO : contactez l'équipe LEMO avec le bouton\.$/m);
  assert.match(end, /\[Contacter LEMO\] .*\/go\/r\/[A-Z0-9]{6}$/);
  const ref = await fetch(end.match(/\[Contacter LEMO\] (\S+)$/)[1].replace(/^https?:\/\/[^/]+/, base), { redirect: 'manual', headers: BROWSER });
  assert.match(decodeURIComponent(ref.headers.get('location')), new RegExp(`^https://wa\\.me/${OWNER}\\?text=Bonjour, c'est Mehdi\\. J'ai testé LEMO et j'aimerais en savoir plus sur sa mise en place\\.$`));
  await say(L, 'Créer ma campagne', { buttonId: 'campaign_start' });
  assert.match(await lastOut(L), /^Votre démo LEMO est terminée/, 'une seule campagne par personne');
  await say(L, "Hey LEMO, c'est Mehdi !");
  assert.match(await lastOut(L), /^Votre démo LEMO est terminée/, 'une seule démo par personne');
  // Le participant qui réécrit : merci fixe, sans IA
  await say(P1, 'Super merci !');
  assert.match(await lastOut(P1), /^Merci, votre retour a bien été transmis à Mehdi\./);

  // Le CRM : test A/B et campagne dans la fiche
  const cookie = (await fetch(`${base}/login`, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ email: 'a@test.fr', password: 'motdepasse-test' }) })).headers.get('set-cookie').split(';')[0];
  const crm = await fetch(`${base}/prospection?f=all`, { headers: { cookie } }).then((r) => r.text());
  assert.match(crm, new RegExp(`Sa campagne · ${c.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} · 1 retour`));
});

test('lien du fondateur : toujours « Florio t’invite », même testé sous un autre prénom', async () => {
  const F = OWNER; // numéro du dirigeant de l'entreprise de test
  await query(`insert into members (phone_hash, phone, first_name, invite_code, state) values ($1,$2,'Mehdi','FNDR01','experienced') on conflict (phone_hash) do update set first_name='Mehdi', invite_code='FNDR01'`, [phoneHash(F), F]);
  const page = await fetch(`${base}/i/FNDR01`).then((r) => r.text());
  assert.match(page, /og:title" content="Florio vous invite sur LEMO"/);
});

test('le fondateur peut refaire la démo pour ses tests', async () => {
  await say(OWNER, "Hey LEMO, c'est Florio !");
  assert.match(await lastOut(OWNER), /^Pour que la démo vous parle/);
});

test('relance : compte préparé dans le CRM, démo personnalisée, campagne prête pour son public, à part du test A/B', async () => {
  const cookie = (await fetch(`${base}/login`, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ email: 'a@test.fr', password: 'motdepasse-test' }) })).headers.get('set-cookie').split(';')[0];
  const form = new URLSearchParams({ org: 'UTMB', first_name: 'David', role: 'Direction expérience', phone: '33600112233', audience: 'les bénévoles et les professionnels du territoire', pain: 'Aucun retour des bénévoles pendant la course, seulement un bilan des semaines après.', context: 'Renouvellement 2027 en jeu.' });
  const created = await fetch(`${base}/relances`, { method: 'POST', redirect: 'manual', headers: { cookie, 'Content-Type': 'application/x-www-form-urlencoded' }, body: form });
  assert.equal(created.status, 303);
  const r = await one(`select * from relances where org='UTMB'`);
  assert.match(r.code, /^[A-Z0-9]{6}$/);
  assert.ok(r.moment_question && r.campaign_question, 'questions rédigées par LEMO si laissées vides');
  assert.ok(r.campaign_pitch, 'douleur renseignée : la phrase « pourquoi cette campagne » est rédigée');

  const list = await fetch(`${base}/relances`, { headers: { cookie } }).then((x) => x.text());
  assert.match(list, /<h1>Relances<\/h1>/);
  assert.match(list, /UTMB/);
  assert.match(list, /Pas encore envoyé/);
  assert.match(list, /<p class="empty-c">Aucun retour des bénévoles/, 'sa douleur en attendant sa démo');
  assert.match(list, new RegExp(`wa\\.me/33600112233\\?text=Bonjour%20David`), 'envoi du lien depuis le WhatsApp du fondateur');

  // La page du lien : on connaît déjà son prénom
  const BROWSER = { 'user-agent': 'Mozilla/5.0 (iPhone) Safari' };
  const page = await fetch(`${base}/r/${r.code}`, { headers: BROWSER }).then((x) => x.text());
  assert.match(page, /og:title" content="David, Florio vous a préparé une démo LEMO"/);
  assert.match(page, /Bonjour David,<br>Florio vous a préparé<br>une démo LEMO\./);
  assert.match(page, new RegExp(`"relance":\\{"code":"${r.code}","name":"David","text":null,"nocode":false,"inviter":""\\}`));
  assert.ok((await one('select opened_at from relances where id=$1', [r.id])).opened_at);

  // WhatsApp : accueil personnalisé, sa question, la relance, la synthèse, puis la campagne prête
  const D = '33600112233';
  await say(D, `Hey LEMO, c'est David ! (relance ${r.code})`);
  const outsOf = async (phone) => (await query(`select body from messages where phone_hash=$1 and direction='out' order by seq`, [phoneHash(phone)])).map((x) => x.body);
  let outs = await outsOf(D);
  assert.match(outs[0], /^Bonjour David\. Je suis LEMO.*Florio vous a préparé cette démo pour UTMB\./);
  assert.equal(outs[2], r.moment_question);
  await say(D, "Hier soir, briefing des bénévoles au ravitaillement : beaucoup de stress au départ, puis une vraie fierté quand tout a fonctionné.");
  await say(D, "Quand une bénévole a pris la parole pour remercier l'équipe, ça a changé l'ambiance.");
  const m = await one('select * from members where phone_hash=$1', [phoneHash(D)]);
  assert.equal(m.track, 'relance');
  assert.equal(m.variant, null, 'pas de test A/B pour une relance');
  outs = await outsOf(D);
  const last = outs[outs.length - 1];
  assert.match(last, /^\*À vous de le faire vivre\*\nNous avons préparé une campagne pour UTMB\.\n\*Pour :\* les bénévoles et les professionnels du territoire\n/);
  assert.match(last, /Nous avons préparé une campagne pour UTMB\./);
  assert.match(last, new RegExp(`La question :\\* « ${r.campaign_question.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} »`));
  assert.match(last, /\[Envoyer la campagne\] .*\/go\/c\/[A-Z0-9]{6}$/);
  assert.ok(last.includes(r.campaign_pitch), 'la campagne est reliée à sa douleur');
  assert.ok(outs.some((o) => /^\*Et pour UTMB\*\n/.test(o.split('\n\n').find((b) => b.startsWith('*Et pour')) || '')), 'la synthèse relie son moment à l’enjeu du compte');

  // Hors Early adopters et hors test A/B ; suivi dans Relances
  const crm = await fetch(`${base}/prospection?f=all`, { headers: { cookie } }).then((x) => x.text());
  assert.doesNotMatch(crm, /data-phone="33600112233"/);
  const after = await fetch(`${base}/relances`, { headers: { cookie } }).then((x) => x.text());
  assert.match(after, /Démo terminée/);
  assert.equal((await one(`select count(*)::int as n from ab_events where member_id=$1 and variant='R' and kind='campaign_created'`, [m.id])).n, 1);

  // Fin de démo : pas d'invitations en cascade, seulement « Contacter LEMO »
  await say(D, 'Merci, et maintenant ?');
  const end = await lastOut(D);
  assert.match(end, /^Votre démo LEMO est terminée/);
  assert.doesNotMatch(end, /inviter 5 personnes/);
  assert.match(end, /\[Contacter LEMO\]/);
});

test('relance en scénario sur mesure : réglé dans le CRM avec l’IA, vécu comme un invité VIP, puis son avis', async () => {
  const cookie = (await fetch(`${base}/login`, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ email: 'a@test.fr', password: 'motdepasse-test' }) })).headers.get('set-cookie').split(';')[0];
  const post = (path, body) => fetch(`${base}${path}`, { method: 'POST', redirect: 'manual', headers: { cookie, 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body) });
  await post('/relances', { org: 'Plenitude Arena', first_name: 'Théo', audience: 'les invités VIP en loge', pain: 'Personne n’a les coordonnées des invités des marques en loge.' });
  const r = await one(`select * from relances where org='Plenitude Arena'`);

  // L'IA propose le scénario, il reste en brouillon tant qu'il n'est pas validé
  let page = await post(`/relances/${r.id}/scenario`, { action: 'ai', mode: 'scenario', persona: '', scenario_brief: 'La marque partenaire transmet le lien WhatsApp à ses invités.', steps_json: '[]', instruction: '' }).then((x) => x.text());
  assert.match(page, /Scénario · Plenitude Arena/);
  assert.match(page, /Brouillon/);
  let s = await one('select * from relances where id=$1', [r.id]);
  assert.equal(s.mode, 'scenario');
  assert.ok(s.scenario.length >= 3 && s.scenario.some((x) => x.kind === 'question'));
  assert.equal(s.scenario_ready, false);
  page = await post(`/relances/${r.id}/scenario`, { action: 'ready', mode: 'scenario', persona: s.persona, scenario_brief: s.scenario_brief, steps_json: JSON.stringify(s.scenario) }).then((x) => x.text());
  assert.match(page, /En route/);
  s = await one('select * from relances where id=$1', [r.id]);
  assert.equal(s.scenario_ready, true);

  // WhatsApp : l'assistant de la marque accueille, puis questions à chaud et le lendemain
  const T = '33600445566';
  const outsOf = async (phone) => (await query(`select body from messages where phone_hash=$1 and direction='out' order by seq`, [phoneHash(phone)])).map((x) => x.body);
  await say(T, `Hey LEMO, c'est Théo ! (${r.code})`);
  let outs = await outsOf(T);
  assert.match(outs[0], /^Bonjour Théo, je suis l’assistant de Plenitude Arena\./);
  const questions = s.scenario.filter((x) => x.kind === 'question');
  assert.ok(outs[outs.length - 1].endsWith(questions[0].text), 'attend la réponse à la première question');
  assert.match(outs.join('\n'), /_Quelques minutes avant le début_/);
  await say(T, 'Super soirée, mais vingt minutes d’attente au bar de la loge, personne pour nous servir.');
  outs = await outsOf(T);
  assert.ok(outs[outs.length - 1].endsWith(questions[1].text));
  await say(T, 'Je retiens le concert, mais le bar a gâché un peu la fin.');
  outs = await outsOf(T);
  assert.match(outs[outs.length - 2], /^\*Ce que Plenitude Arena aurait capté\*\n\*Ressenti :\*/);
  assert.match(outs[outs.length - 1], /^\*Et vous, Théo \?\*/);
  await say(T, 'Très parlant, je vois bien le cas des invités des marques.');
  const end = await lastOut(T);
  assert.match(end, /Votre démo LEMO est terminée/);
  assert.match(end, /\[Contacter LEMO\]/);
  const m = await one('select * from members where phone_hash=$1', [phoneHash(T)]);
  assert.equal(m.state, 'experienced');
  assert.equal(m.scenario_answers.length, 2);
  const list = await fetch(`${base}/relances`, { headers: { cookie } }).then((x) => x.text());
  assert.match(list, /<div class="lbl">Son avis sur la démo<\/div><p class="q">Très parlant/);
});

test('assistant : une fiche de relance entière (et son scénario) à partir de notes en vrac', async () => {
  const cookie = (await fetch(`${base}/login`, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ email: 'a@test.fr', password: 'motdepasse-test' }) })).headers.get('set-cookie').split(';')[0];
  const post = (path, body) => fetch(`${base}${path}`, { method: 'POST', redirect: 'manual', headers: { cookie, 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body) });
  const empty = await post('/relances/assist', { notes: '' });
  assert.equal(empty.status, 400);
  const page = await post('/relances/assist', { notes: 'Margaux, marketing digital pour Stade Ernest, 06 12 34 56 78. Les supporters ne laissent aucun retour pendant le match.' }).then((x) => x.text());
  assert.match(page, /Fiche remplie à partir de vos notes/);
  const r = await one(`select * from relances where org='Stade Ernest'`);
  assert.ok(r, 'fiche créée');
  assert.equal(r.first_name, 'Margaux');
  assert.equal(r.phone, '33612345678');
  assert.match(r.pain, /supporters/);
  assert.ok(r.campaign_pitch && r.moment_question);
  assert.equal(r.mode, 'scenario');
  assert.equal(r.scenario_ready, false, 'le scénario attend la validation du fondateur');
  assert.ok(r.scenario.some((x) => x.kind === 'question'));
  // Compléter une fiche existante : on garde ce qui est rempli
  await post('/relances/assist', { id: r.id, notes: 'Elle préfère être contactée le matin.' });
  const r2 = await one('select * from relances where id=$1', [r.id]);
  assert.equal(r2.org, 'Stade Ernest');
  assert.equal(r2.code, r.code);
});

test('atelier : démo construite en conversation avec l’IA, boutons et relance LEMO, puis lien', async () => {
  const cookie = (await fetch(`${base}/login`, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ email: 'a@test.fr', password: 'motdepasse-test' }) })).headers.get('set-cookie').split(';')[0];
  const post = (path, body = {}) => fetch(`${base}${path}`, { method: 'POST', redirect: 'manual', headers: { cookie, 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body) });
  const list0 = await fetch(`${base}/relances`, { headers: { cookie } }).then((x) => x.text());
  assert.match(list0, /Nouvelle démo/);
  assert.doesNotMatch(list0, /Formulaire classique/);
  const created = await post('/relances/atelier');
  assert.equal(created.status, 303);
  const url = created.headers.get('location');
  const id = url.split('/')[2];
  let page = await fetch(`${base}${url}`, { headers: { cookie } }).then((x) => x.text());
  assert.match(page, /Racontez-moi le rendez-vous/);
  const draft = await one('select * from relances where id=$1', [id]);
  assert.equal(draft.draft, true);
  // Brouillon : le lien ne lance rien
  assert.equal((await fetch(`${base}/r/${draft.code}`, { headers: { 'user-agent': 'Mozilla/5.0 (iPhone)' } })).status, 404);

  // Validation refusée tant qu'il manque l'essentiel
  await post(`/relances/${id}/atelier`, { message: 'Rendez-vous avec Julie, pour Aéroport de Bordeaux, 06 11 22 33 44. Sa douleur : en cas de retard, personne ne dit rien. Ajoute deux boutons puis une relance.' });
  page = await post(`/relances/${id}/atelier/valider`).then((x) => x.text());
  assert.match(page, /Il manque son public/);
  await post(`/relances/${id}/atelier`, { message: 'Son public : les passagers.' });
  let r = await one('select * from relances where id=$1', [id]);
  assert.equal(r.org, 'Aéroport de Bordeaux');
  assert.equal(r.first_name, 'Julie');
  assert.equal(r.phone, '33611223344');
  assert.ok(r.chat.length >= 5, 'la conversation est gardée');
  assert.ok(r.scenario.some((s) => s.kind === 'buttons' && s.options.length === 3));
  assert.ok(r.scenario.some((s) => s.kind === 'followup'));
  const ok = await post(`/relances/${id}/atelier/valider`);
  assert.equal(ok.status, 303);
  page = await fetch(`${base}${url}`, { headers: { cookie } }).then((x) => x.text());
  assert.match(page, /La démo est prête/);
  assert.match(page, /wa\.me\/33611223344\?text=Bonjour%20Julie%2C%20suite%20%C3%A0%20notre%20%C3%A9change/);

  // WhatsApp : question, boutons, relance écrite en direct, fin automatique
  const J = '33611223344';
  r = await one('select * from relances where id=$1', [id]);
  await say(J, `Hey LEMO, c'est Julie ! (${r.code})`);
  await say(J, 'Embarquement fluide mais aucune info sur le retard.');
  let out = await query(`select kind, body from messages where phone_hash=$1 and direction='out' order by seq desc limit 1`, [phoneHash(J)]);
  assert.equal(out[0].kind, 'interactive', 'les boutons sont envoyés');
  await say(J, 'Moyen');
  const m = await one('select * from members where phone_hash=$1', [phoneHash(J)]);
  assert.equal(r.scenario[m.scenario_step].kind, 'followup');
  assert.ok(m.followup && (await lastOut(J)).endsWith(m.followup), 'relance écrite par LEMO');
  await say(J, 'De la frustration, on se sent oubliés.');
  const outs = (await query(`select body from messages where phone_hash=$1 and direction='out' order by seq`, [phoneHash(J)])).map((x) => x.body);
  assert.match(outs.at(-2), /^\*Ce que Aéroport de Bordeaux aurait capté\*/);
  assert.match(outs.at(-1), /^\*Et vous, Julie \?\*/);
  const m2 = await one('select scenario_answers from members where phone_hash=$1', [phoneHash(J)]);
  assert.equal(m2.scenario_answers.length, 3);
  assert.equal(m2.scenario_answers[2].question, m.followup);
});

test('mise en situation : page qui explique, opt-in, repères, relance LEMO, fin « Sans LEMO / Avec LEMO »', async () => {
  await query(`insert into relances (code, org, first_name, audience, moment_question, campaign_title, campaign_subject, campaign_question, mode, scenario_ready, persona,
      landing_title, landing_lines, landing_button, wa_message, outro, scenario)
    values ('ACCTST','l’Accor Arena','Maximilien','les invités VIP en loge','','','','','scenario',true,'l’assistant VIP de l’Accor Arena',
      'Bonjour Maximilien,\nprenez la place d’un invité d’EDF.', 'EDF transfère ce lien à ses invités.\nL’invité reçoit les infos et accepte d’être recontacté.', 'Recevoir les dernières infos',
      'Bonjour, je suis invité par EDF, je veux les dernières infos.', '*Sans LEMO :* rien.', $1)`,
    [JSON.stringify([
      { when: '', kind: 'message', text: 'Bonsoir Maximilien, bienvenue de la part d’EDF.', options: [] },
      { when: '', kind: 'note', text: '22h40, le concert se termine', options: [] },
      { when: '', kind: 'question', text: 'Comment avez-vous vécu la soirée ?', options: [] },
      { when: '', kind: 'followup', text: 'Creuser le moment marquant.', options: [] },
      { when: '', kind: 'note', text: 'Le lendemain matin, l’invité reçoit :', options: [] },
      { when: '', kind: 'buttons', text: 'Le prochain concert qui vous ferait revenir ?', options: ['Rap / urbain', 'Pop / variété', 'Rock / électro'] },
    ])]);
  const page = await fetch(`${base}/r/ACCTST`, { headers: { 'user-agent': 'Mozilla/5.0 (iPhone)' } }).then((x) => x.text());
  assert.match(page, /prenez la place d’un invité d’EDF/);
  assert.match(page, /<ol class="how"><li>EDF transfère ce lien/);
  assert.match(page, />Recevoir les dernières infos</);
  assert.match(page, /"text":"Bonjour, je suis invité par EDF, je veux les dernières infos\."/);
  const M = '33600778899';
  await say(M, 'Bonjour, je suis invité par EDF, je veux les dernières infos. (ACCTST)');
  let outs = (await query(`select body from messages where phone_hash=$1 and direction='out' order by seq`, [phoneHash(M)])).map((x) => x.body);
  assert.equal(outs[1], '_22h40, le concert se termine_');
  await say(M, 'Super concert, mais trente minutes au vestiaire en sortant.');
  await say(M, 'De l’agacement, la soirée finissait mal.');
  await say(M, 'Rap / urbain');
  const end = await lastOut(M);
  assert.match(end, /^\*Fin de la simulation\. Ce que l’Accor Arena a capté :\*/);
  assert.match(end, /\*Son choix :\* Rap \/ urbain/);
  assert.match(end, /\*Sans LEMO :\* rien\./);
  assert.match(end, /\[On en parle \?\]/);
  const m = await one('select state from members where phone_hash=$1', [phoneHash(M)]);
  assert.equal(m.state, 'experienced', 'pas de question d’avis : terminé');
});

test('démo générique (prospection) : « Florio vous invite », fin à deux choix, 3 invitations, team LEMO sur WhatsApp', async () => {
  await query(`insert into relances (code, org, first_name, audience, moment_question, campaign_title, campaign_subject, campaign_question, generic, wa_message)
    values ('GENTST','Démo LEMO','','votre public','Pouvez-vous me décrire un moment marquant de votre journée ? Par écrit ou en vocal.','','','', true,
      'Hey LEMO, je souhaite tester le fonctionnement et l’analyse')`);
  const UA = { 'user-agent': 'Mozilla/5.0 (iPhone)' };
  const page = await fetch(`${base}/r/GENTST`, { headers: UA }).then((x) => x.text());
  assert.match(page, /og:title" content="Florio vous invite à tester LEMO sur WhatsApp\."/);
  assert.match(page, /og:description" content="Une invitation privée\. Vivez la data émotionnelle en temps réel, en un message WhatsApp\."/);
  assert.match(page, /Florio vous invite à tester LEMO<br>sur WhatsApp\./);
  assert.match(page, /"relance":\{"code":"GENTST","name":"","text":"[^"]*","nocode":true,"inviter":""\}/, 'pas de prénom connu : la page le demande');
  assert.match(page, /placeholder="Votre prénom"/);
  const G = '33600999888';
  await say(G, 'Hey LEMO, je souhaite tester le fonctionnement et l’analyse (GENTST)', { profileName: 'Margot Durand' });
  const outsOf = async (phone) => (await query(`select body, kind from messages where phone_hash=$1 and direction='out' order by seq`, [phoneHash(phone)]));
  let outs = (await outsOf(G)).map((x) => x.body);
  assert.equal(outs.length, 2, 'deux messages d’accueil');
  assert.equal(outs[0], "Bonjour Margot, je suis LEMO, le moteur d'analyse émotionnelle en temps réel : avant, pendant et après chaque expérience. Je vous ai préparé cette démo.");
  assert.equal(outs[1], 'Pouvez-vous me décrire un moment marquant de votre journée ? Par écrit ou en vocal.\n\n_Vos réponses restent confidentielles. Écrivez STOP à tout moment pour tout arrêter._');
  // Hors démo : question sur LEMO -> rappel + question reposée ; demande de contact -> coordonnées + question reposée
  await say(G, 'Combien ça coûte ?');
  assert.equal(await lastOut(G), "Je suis en mode démo : je ne peux pas répondre à cette demande ici.\n\nPour continuer la démo : Pouvez-vous me décrire un moment marquant de votre journée ? Par écrit ou en vocal.");
  await say(G, 'Je peux avoir votre numéro ?');
  assert.match(await lastOut(G), /^Vous pouvez joindre Florio, de la team LEMO :\nflorio@lemohq\.com\n\+33 6 85 53 17 39\n\nPour continuer la démo : Pouvez-vous/);
  assert.equal((await one('select state from members where phone_hash=$1', [phoneHash(G)])).state, 'awaiting_experience', 'la démo attend toujours le récit');
  // Récit trop court : une seule relance, puis LEMO analyse une situation type (pas de deuxième relance)
  await say(G, 'Tout ok');
  assert.equal(await lastOut(G), "Merci ! Il me manque quelques détails pour que vous viviez pleinement la démo.\n\nUne dernière question : avez-vous commandé tout ce qui vous faisait envie ce jour-là ?\n\n_Conseil : le vocal est le plus simple et le plus rapide._");
  await say(G, 'Top');
  const short = (await outsOf(G)).map((x) => x.body);
  const ex = short.findIndex((b) => b.startsWith('Merci ! Pour vous montrer ce que LEMO capte, prenons une situation type :'));
  assert.ok(ex > 0, 'situation type annoncée');
  assert.match(short[ex], /Samedi soir, table réservée à 20 h/);
  assert.ok(short[ex + 1].startsWith('_Voici un petit extrait de ce que pourrait recevoir le restaurateur :_\n*Vu par LEMO'), 'puis la synthèse');
  assert.equal(short.filter((b) => /_Conseil : le vocal/.test(b)).length, 1, 'une seule relance');
  await say(G, 'Hey LEMO, je souhaite tester le fonctionnement et l’analyse (GENTST)', { profileName: 'Margot Durand' });
  await say(G, 'Ce matin, réunion tendue avec un client, puis un vrai soulagement quand on a trouvé une solution ensemble avant midi.');
  await say(G, 'Le moment où il a souri en disant enfin une bonne nouvelle, ça a tout changé pour la journée.');
  const rows = await outsOf(G);
  const synth = rows.find((o) => o.body.startsWith('_Voici un petit extrait de ce que pourrait recevoir le restaurateur :_\n*Vu par LEMO')).body;
  assert.match(synth, /\*Réponse probable à une enquête à J\+4 :\*/);
  assert.match(synth, /\*La différence :\* à chaud/);
  const last = rows.at(-1);
  assert.equal(last.kind, 'interactive');
  assert.equal(last.body, 'Cette petite démo vous a plu ?\nEnvie d’en savoir plus : la team LEMO peut vous recontacter. Vous pouvez aussi inviter 3 personnes à tester.');
  assert.doesNotMatch(rows.map((x) => x.body).join('\n'), /capitaine/i);
  const m = await one('select * from members where phone_hash=$1', [phoneHash(G)]);
  assert.equal(m.first_name, 'Margot Durand', 'prénom repris du profil WhatsApp');

  // 1. Être recontacté : Florio prend contact, la fiche le signale
  await say(G, 'Être recontacté', { buttonId: 'gen_captain' });
  assert.equal(await lastOut(G), 'Merci 🙂\nUn membre de la team LEMO va prendre contact avec vous.');
  assert.ok((await one('select wants_contact_at from members where phone_hash=$1', [phoneHash(G)])).wants_contact_at, 'demande de contact enregistrée');
  // 2. Invitations : lien personnel, page au prénom de Margot
  await say(G, 'Inviter 3 personnes', { buttonId: 'gen_invite' });
  const share = await lastOut(G);
  assert.match(share, /^Voici votre lien personnel, valable pour 3 personnes :\n\S+\/r\/LEMO\/[A-Z0-9]{6}\n\nTouchez le bouton, choisissez-les et ajoutez votre petit mot\./);
  const shareText = decodeURIComponent(share.match(/text=(.*)$/)[1]);
  assert.match(shareText, /^\S+\/r\/LEMO\/[A-Z0-9]{6}$/, 'uniquement le lien, pas de texte tout prêt');
  assert.ok(share.includes(encodeURIComponent(`/r/LEMO/${m.invite_code}`)) || share.includes(encodeURIComponent(`/r/LEMO/`)), 'lien personnel');
  await query(`update relances set code='LEMO' where code='GENTST'`);
  const invPage = await fetch(`${base}/r/LEMO/${m.invite_code}`, { headers: UA }).then((x) => x.text());
  assert.match(invPage, /og:title" content="Margot vous invite à tester LEMO sur WhatsApp\."/);
  assert.match(invPage, new RegExp(`"code":"LEMO ${m.invite_code}"`), 'le message prêt porte le code de Margot');
  const I1 = '33600555001';
  await say(I1, `Hey LEMO, je souhaite tester le fonctionnement et l’analyse (LEMO ${m.invite_code})`);
  assert.match((await outsOf(I1))[0].body, /^Bonjour, je suis LEMO/);
  assert.equal((await one('select invited_by from members where phone_hash=$1', [phoneHash(I1)])).invited_by, m.id);
  // Limite : 3 personnes par lien
  await say('33600555002', `Bonjour LEMO, c'est Danielle. Je souhaite tester l'analyse émotionnelle. (LEMO ${m.invite_code})`);
  assert.match((await outsOf('33600555002'))[0].body, /^Bonjour Danielle, je suis LEMO/, 'prénom saisi sur la page');
  assert.equal((await one('select first_name from members where phone_hash=$1', [phoneHash('33600555002')])).first_name, 'Danielle');
  await say('33600555003', `Hey LEMO, je souhaite tester (LEMO ${m.invite_code})`);
  await say('33600555006', `Hey LEMO, je souhaite tester (LEMO ${m.invite_code})`);
  assert.match(await lastOut('33600555006'), /déjà été utilisé par le nombre maximum de personnes/);
  // Équipe LEMO : invitations illimitées
  await query(`insert into unlimited_inviters (phone, name) values ('33600888000','Riad Test')`);
  await query(`insert into members (phone_hash, phone, first_name, track, relance_id, invites_total, state, invite_code) select $1, '33600888000', 'Riad', 'relance', id, 3, 'experienced', 'TEAMRD' from relances where code='LEMO'`, [phoneHash('33600888000')]);
  for (const p of ['33600888001', '33600888002', '33600888003', '33600888004', '33600888005']) await say(p, `Hey LEMO, je souhaite tester (LEMO TEAMRD)`);
  assert.equal((await one(`select count(*)::int as n from members where invited_by=(select id from members where invite_code='TEAMRD')`)).n, 5, 'pas de limite pour l’équipe');
  await say('33600888000', 'Inviter 3 personnes', { buttonId: 'gen_invite' });
  assert.match(await lastOut('33600888000'), /^Voici votre lien personnel, sans limite d’invitations :\n\S+\/r\/LEMO\/TEAMRD\n/);
  // Message sans code : l'invitant est retrouvé grâce au prénom saisi sur la page
  await fetch(`${base}/i/evt?k=continue&r=LEMO&i=TEAMRD&n=Pa%C3%BCl`, { method: 'POST' });
  await say('33600888010', "Bonjour LEMO, c'est Paül. Je souhaite tester l'analyse émotionnelle.");
  assert.match((await outsOf('33600888010'))[0].body, /^Bonjour Paül, je suis LEMO/);
  assert.equal((await one('select i.invite_code from members m join members i on i.id=m.invited_by where m.phone_hash=$1', [phoneHash('33600888010')])).invite_code, 'TEAMRD');
  // Sans page notée : lien principal, sans invitant
  await say('33600888011', "Bonjour LEMO, c'est Zoé. Je souhaite tester l'analyse émotionnelle.");
  assert.match((await outsOf('33600888011'))[0].body, /^Bonjour Zoé, je suis LEMO/);
  assert.equal((await one('select invited_by from members where phone_hash=$1', [phoneHash('33600888011')])).invited_by, null);
  // Récit qui couvre déjà l'objectif du patron : pas de relance, synthèse directe
  const Z = '33600888011';
  await say(Z, "Samedi midi, accueil adorable et plat du jour excellent, mais le service était si lent qu'on a renoncé au dessert et au café. On reviendra pour la cuisine, mais pas un jour pressé, c'est certain.");
  const zo = (await outsOf(Z)).map((x) => x.body);
  assert.ok(zo.includes("Merci, j'ai tout ce qu'il me faut."), 'pas de relance');
  assert.ok(zo.some((b) => b.startsWith('_Voici un petit extrait de ce que pourrait recevoir le restaurateur')), 'synthèse directe');
  assert.doesNotMatch(zo.join('\n'), /dernière question|situation type/);
  assert.equal((await one('select state from members where phone_hash=$1', [phoneHash(Z)])).state, 'experienced');
  // Lien court d'un membre de l'équipe (/7) : même démo, à son nom, compté à part
  await query(`update unlimited_inviters set short_link='7' where phone='33600888000'`);
  const shortPage = await fetch(`${base}/7`, { headers: UA }).then((x) => x.text());
  assert.match(shortPage, /og:title" content="Riad vous invite à tester LEMO sur WhatsApp\."/);
  assert.match(shortPage, /og:url" content="[^"]*\/7"/);
  assert.ok((await one(`select count(*)::int as n from relance_events where source='TEAMRD' and kind='view'`)).n >= 1);
  const ckS = (await fetch(`${base}/login`, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ email: 'a@test.fr', password: 'motdepasse-test' }) })).headers.get('set-cookie').split(';')[0];
  const prosS = await fetch(`${base}/prospection`, { headers: { cookie: ckS } }).then((x) => x.text());
  assert.match(prosS, /Lien utilisé par Florio[\s\S]*Lien utilisé par Riad Test[\s\S]*\/7<\/code>/);
  assert.equal((await fetch(`${base}/8`, { redirect: 'manual' })).status, 404, 'lien court inconnu');
  // Vue « Illimités » du CRM : liste, ajout (numéro saisi au format français), retrait
  const ckU = (await fetch(`${base}/login`, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ email: 'a@test.fr', password: 'motdepasse-test' }) })).headers.get('set-cookie').split(';')[0];
  assert.match(await fetch(`${base}/illimites`, { headers: { cookie: ckU } }).then((x) => x.text()), /Riad Test[\s\S]*démo faite, 6 personnes invitées/);
  await fetch(`${base}/illimites`, { method: 'POST', redirect: 'manual', headers: { cookie: ckU, 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ name: 'Bruno Test', phone: '06 08 82 72 99' }) });
  assert.equal((await one(`select name from unlimited_inviters where phone='33608827299'`)).name, 'Bruno Test');
  await fetch(`${base}/illimites/retirer`, { method: 'POST', redirect: 'manual', headers: { cookie: ckU, 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ phone: '33600888000' }) });
  assert.equal(await one(`select 1 from unlimited_inviters where phone='33600888000'`), null);
  assert.equal((await one(`select invites_total from members where phone='33600888000'`)).invites_total, 3);

  // Le lien d'invitation du CRM, en Prospection
  const ck = (await fetch(`${base}/login`, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ email: 'a@test.fr', password: 'motdepasse-test' }) })).headers.get('set-cookie').split(';')[0];
  const pros = await fetch(`${base}/prospection?f=all`, { headers: { cookie: ck } }).then((x) => x.text());
  assert.ok(pros.includes(`data-copy="${config.publicUrl}/"`), 'le lien d’invitation est la racine de l’adresse publique');
  assert.match(await fetch(`${base}/r/LEMO/INVITE`, { headers: UA }).then((x) => x.text()), /og:title" content="Florio vous invite à tester LEMO sur WhatsApp\."/);
  // Racine de l'adresse publique = la démo ; toute autre adresse = entrée du CRM
  assert.equal((await fetch(`${base}/`, { redirect: 'manual' })).status, 302);
  const savedUrl = config.publicUrl;
  config.publicUrl = base;
  const root = await fetch(`${base}/`, { headers: UA }).then((x) => x.text());
  config.publicUrl = savedUrl;
  assert.match(root, /og:title" content="Florio vous invite à tester LEMO sur WhatsApp\."/);
  assert.ok(root.includes(`og:url" content="${base}/"`));
  assert.match(pros, /<div class="lbl">Son moment<\/div><p>Ce matin, réunion tendue/);
  assert.match(pros, /invité par Margot Durand/);
  const mNote = await one(`select id from members where invited_by is not null order by created_at limit 1`);
  assert.equal((await fetch(`${base}/early-adopters/${mNote.id}/note`, { method: 'POST', headers: { cookie: ck, 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ note: 'Envoyé par Igor, directeur d’hôtel à Megève' }) })).status, 204);
  assert.match(await fetch(`${base}/prospection?f=all`, { headers: { cookie: ck } }).then((x) => x.text()), /Infos ajoutées par Florio[\s\S]*Envoyé par Igor, directeur d’hôtel à Megève/);
  assert.match(pros, /Démo pas terminée · S’est arrêté\(e\) après l’accueil/);
  assert.ok(pros.includes(encodeURIComponent('J’ai vu que vous aviez commencé la démo sur WhatsApp.\n\nAuriez-vous, vous ou vos équipes, une quinzaine de minutes')), 'message de relance prérempli');
  assert.match(pros, /Demande à être recontacté \(/);
  assert.doesNotMatch(await fetch(`${base}/relances`, { headers: { cookie: ck } }).then((x) => x.text()), /\/r\/LEMO/);

  // Bouton de fin touché après effacement de la fiche : renvoi vers la démo, pas l'assistant dirigeant
  await say('33600777999', 'Inviter 3 personnes', { buttonId: 'gen_invite' });
  assert.match(await lastOut('33600777999'), /^Cette démo n'est plus active\. Pour la refaire : /);
  // Fin : un seul message, sauf demande de contact (toujours redirigée vers Florio)
  const before = (await outsOf(G)).length;
  await say(G, 'Créer une campagne'); // plus de campagne : message de fin, rien d'autre
  await say(G, 'Encore une question');
  let after = (await outsOf(G)).map((x) => x.body);
  assert.equal(after.length, before + 1);
  assert.equal((await one('select count(*)::int as n from campaigns where member_id=$1', [m.id])).n, 0);
  assert.match(after.at(-1), /^La démo LEMO est terminée : je ne peux pas répondre aux messages ici\. Vous pouvez écrire directement à Florio\.\n\[Écrire à Florio\] https:\/\/wa\.me\/33685531739/);
  await say(G, 'Vous pouvez me donner vos coordonnées ?');
  after = (await outsOf(G)).map((x) => x.body);
  assert.match(after.at(-1), /^Vous pouvez joindre Florio, de la team LEMO :\nflorio@lemohq\.com\n\+33 6 85 53 17 39\n\[Écrire à Florio\]/);
});

test('scénario : choix multiples (« 1 et 4 »), confirmation, alerte, retour libre, fin', async () => {
  const opts = ['Chamonix ↔ Sallanches', 'Sallanches ↔ Bonneville', 'Bonneville ↔ Annemasse, accès à Vallard', 'Annemasse ↔ Valserhône / Bellegarde, accès à Bardonnex', 'Tunnel du Mont-Blanc ↔ Italie'];
  await query(`insert into relances (code, org, first_name, audience, moment_question, campaign_title, campaign_subject, campaign_question, mode, scenario_ready, wa_message, outro, scenario)
    values ('MULTST','ATMB','Michel','les usagers','','','','','scenario',true,'Bonjour, je souhaite recevoir les infos trafic du réseau ATMB.','*Sans LEMO :* rien.',$1)`,
    [JSON.stringify([
      { when: '', kind: 'message', text: 'Bienvenue sur le canal WhatsApp officiel d’ATMB.', options: [] },
      { when: '', kind: 'multi', text: '*Choisir mes trajets* (plusieurs choix possibles)', options: opts },
      { when: '', kind: 'note', text: 'Mardi, 7h42', options: [] },
      { when: '', kind: 'message', text: '*ATMB · Alerte trafic*\nÉboulement sur la RN205.', options: [] },
      { when: '', kind: 'question', text: 'Un retour sur cette perturbation ? Par écrit ou en vocal.', options: [] },
      { when: '', kind: 'message', text: 'Merci, votre retour est transmis aux équipes ATMB.', options: [] },
    ])]);
  const { parseMulti } = await import('../src/relances.js');
  assert.deepEqual(parseMulti('1 et 4', opts), [opts[0], opts[3]]);
  assert.deepEqual(parseMulti('tout', opts), opts);
  assert.deepEqual(parseMulti('le tunnel et Chamonix', opts), [opts[0], opts[4]]);
  const M = '33600123987';
  await say(M, 'Bonjour, je souhaite recevoir les infos trafic du réseau ATMB. (MULTST)');
  assert.match(await lastOut(M), /1\. Chamonix ↔ Sallanches\n2\. Sallanches ↔ Bonneville[\s\S]*Répondez avec les numéros/);
  await say(M, 'je ne sais pas');
  assert.match(await lastOut(M), /^Répondez avec les numéros de la liste/);
  await say(M, '1 et 4');
  const outs = (await query(`select body from messages where phone_hash=$1 and direction='out' order by seq`, [phoneHash(M)])).map((x) => x.body);
  assert.ok(outs.includes(`C'est noté. Vous suivez :\n• ${opts[0]}\n• ${opts[3]}`));
  assert.match(outs.at(-1), /^Un retour sur cette perturbation/);
  assert.ok(outs.includes('_Mardi, 7h42_'));
  await say(M, 'Bloqué 25 minutes sans savoir quand ça repartait, aucune info sur place.');
  const end = await lastOut(M);
  assert.match(end, /^\*Fin de la simulation\. Ce qu’ATMB a capté :\*/);
  assert.match(end, /\*Son choix :\* Chamonix ↔ Sallanches, Annemasse/);
});

test('scénario : formulaire WhatsApp (cases à cocher) et bouton « Prévenir un usager »', async () => {
  const opts = ['Chamonix ↔ Sallanches', 'Sallanches ↔ Bonneville', 'Bonneville ↔ Annemasse', 'Annemasse ↔ Valserhône', 'Tunnel du Mont-Blanc ↔ Italie'];
  await query(`insert into relances (code, org, first_name, audience, moment_question, campaign_title, campaign_subject, campaign_question, mode, scenario_ready, outro, scenario)
    values ('FLOTST','ATMB','Céline','les usagers','','','','','scenario',true,'*Sans LEMO :* rien.',$1)`,
    [JSON.stringify([
      { when: '', kind: 'multi', text: 'Choisissez vos trajets.', options: opts, flow: { id: '1163503899466170', cta: 'Choisir mes trajets', screen: 'TRAJETS', field: 'trajets' } },
      { when: '', kind: 'question', text: '*Alerte trafic* Éboulement. Un retour ? Répondez ici.', options: [], cta: { text: 'Prévenir un usager', share: 'Alerte ATMB : éboulement. Recevez l’info trafic : {link}' } },
    ])]);
  const F = '33600456123';
  await say(F, 'Bonjour (FLOTST)');
  let last = await one(`select kind, body from messages where phone_hash=$1 and direction='out' order by seq desc limit 1`, [phoneHash(F)]);
  assert.equal(last.kind, 'interactive');
  assert.equal(last.body, 'Choisissez vos trajets.\n[Choisir mes trajets]');
  await say(F, '', { flow: { trajets: ['1', '5'], flow_token: 'x' } });
  const outs = (await query(`select body from messages where phone_hash=$1 and direction='out' order by seq`, [phoneHash(F)])).map((x) => x.body);
  assert.ok(outs.includes(`C'est noté. Vous suivez :\n• ${opts[0]}\n• ${opts[4]}`));
  assert.match(outs.at(-1), /\[Prévenir un usager\] https:\/\/wa\.me\/\?text=Alerte%20ATMB.*%2Fr%2FFLOTST$/);
  // Fin sur un simple merci : son avis est gardé, pas de synthèse
  await query(`update relances set silent_end=true where code='FLOTST'`);
  const before = outs.length;
  await say(F, 'Très clair, on en reparle vite.');
  const after = (await query(`select body from messages where phone_hash=$1 and direction='out' order by seq`, [phoneHash(F)])).map((x) => x.body);
  assert.equal(after.length, before, 'aucun message de synthèse');
  const m = await one('select state, report from members where phone_hash=$1', [phoneHash(F)]);
  assert.equal(m.state, 'experienced');
  assert.equal(m.report.feedback, 'Très clair, on en reparle vite.');
  // Après la fin : un seul message « démo terminée », puis plus rien
  await say(F, 'Et ensuite ?');
  await say(F, 'Merci');
  const fin = (await query(`select body from messages where phone_hash=$1 and direction='out' order by seq`, [phoneHash(F)])).map((x) => x.body);
  assert.equal(fin.length, before + 1);
  assert.match(fin.at(-1), /^Votre démo LEMO est terminée/);
});

test('mesure d’un lien de démo : visites (sans robots), bouton touché, arrivée sur WhatsApp', async () => {
  await query(`insert into relances (code, org, first_name, audience, moment_question, campaign_title, campaign_subject, campaign_question) values ('MESURE','Mesure','Paul','x','Votre moment ?','t','s','q')`);
  const { linkStats } = await import('../src/relances.js');
  await fetch(`${base}/r/MESURE`, { headers: { 'user-agent': 'Mozilla/5.0 (iPhone)' } });
  await fetch(`${base}/r/MESURE`, { headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0)' } });
  await fetch(`${base}/r/MESURE`, { headers: { 'user-agent': 'LinkedInBot/1.0' } });
  await fetch(`${base}/i/evt?k=continue&r=MESURE`, { method: 'POST', headers: { 'user-agent': 'Mozilla/5.0 (iPhone)' } });
  await say('33600777000', 'Hey LEMO, c’est Paul ! (MESURE)');
  const st = await linkStats('MESURE', 7);
  assert.deepEqual({ views: st.views, mobile: st.mobile, continues: st.continues, starts: st.starts }, { views: 2, mobile: 1, continues: 1, starts: 1 });
  const ck = (await fetch(`${base}/login`, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ email: 'a@test.fr', password: 'motdepasse-test' }) })).headers.get('set-cookie').split(';')[0];
  assert.match(await fetch(`${base}/relances`, { headers: { cookie: ck } }).then((x) => x.text()), /Paul · 2 visites, 1 sur WhatsApp/);
  assert.match(await fetch(`${base}/prospection`, { headers: { cookie: ck } }).then((x) => x.text()), /visites de la page/);
});

test('coûts : IA au jeton près, WhatsApp face aux 1 000 messages gratuits', async () => {
  const { costMicroUsd } = await import('../src/llm.js');
  // Opus 5.5 : 4 $ / M jetons lus, 20 $ / M écrits -> 1 000 lus + 500 écrits = 0,014 $
  assert.equal(costMicroUsd('claude-opus-5-5', { input_tokens: 1000, output_tokens: 500 }), 14000);
  await query(`insert into llm_usage (purpose, model, input_tokens, output_tokens, cost_micro_usd) values ('Analyse de la démo','claude-opus-5-5',1000,500,14000)`);
  const cookie = (await fetch(`${base}/login`, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ email: 'a@test.fr', password: 'motdepasse-test' }) })).headers.get('set-cookie').split(';')[0];
  const page = await fetch(`${base}/costs`, { headers: { cookie } }).then((r) => r.text());
  assert.match(page, /<h1>Coûts<\/h1>/);
  assert.match(page, /Analyse de la démo/);
  assert.match(page, /0,014 \$/);
  assert.match(page, /sur 1\s000 gratuits/);
  assert.match(page, /href="\/costs"/);
});

test('relance guidée : contexte, parcours préparé par l’IA, page avec prénom, démo dans le thème, « voilà aussi ce qu’on peut faire »', async () => {
  const cookie = (await fetch(`${base}/login`, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ email: 'a@test.fr', password: 'motdepasse-test' }) })).headers.get('set-cookie').split(';')[0];
  const post = (path, body = {}) => fetch(`${base}${path}`, { method: 'POST', redirect: 'manual', headers: { cookie, 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body) });
  // Formulaire : contexte obligatoire, puis l'IA prépare le parcours
  assert.match(await fetch(`${base}/relances/new`, { headers: { cookie } }).then((x) => x.text()), /Préparer le parcours avec l’IA/);
  assert.equal((await post('/relances/guided', { org: 'Autoroute Test', action: 'fill' })).status, 400);
  const filled = await post('/relances/guided', { org: 'Autoroute Test', first_name: 'Céline', pain: 'Informer les usagers de leur tronçon en temps réel sur WhatsApp.', action: 'fill' }).then((x) => x.text());
  assert.match(filled, /L’IA a préparé le parcours/);
  const r = await one(`select * from relances where org='Autoroute Test'`);
  assert.equal(r.mode, 'guided');
  assert.equal(r.code, 'AUTORO');
  assert.ok(r.moment_question && r.objective && r.last_question && r.example_story && r.outro);
  // Modifier un champ : enregistré tel quel
  await post(`/relances/${r.id}/guided`, { org: r.org, first_name: 'Céline', pain: r.pain, moment_question: r.moment_question, objective: r.objective, last_question: 'Avez-vous été prévenu à temps ?', example_story: r.example_story, outro: 'Voilà aussi ce qu’on peut faire : alerter vos usagers.', action: 'save' });
  assert.equal((await one('select last_question from relances where id=$1', [r.id])).last_question, 'Avez-vous été prévenu à temps ?');
  // Page : prénom demandé, titre au nom du compte, message sans code
  const UA = { 'user-agent': 'Mozilla/5.0 (iPhone)' };
  const page = await fetch(`${base}/r/AUTORO`, { headers: UA }).then((x) => x.text());
  assert.match(page, /og:title" content="Florio vous a préparé une démo LEMO pour Autoroute Test\."/);
  assert.match(page, /placeholder="Votre prénom"/);
  assert.match(page, /"name":"","text":"Bonjour LEMO, c'est \{prenom\}\. Je souhaite tester la démo LEMO pour Autoroute Test\.","nocode":true/);
  // WhatsApp : la page a noté le prénom ; le message suffit
  await fetch(`${base}/i/evt?k=continue&r=AUTORO&n=Michel`, { method: 'POST' });
  const P = '33600999555';
  await say(P, "Bonjour LEMO, c'est Michel. Je souhaite tester la démo LEMO pour Autoroute Test.", { profileName: 'Michel Dupont' });
  const outs = async () => (await query(`select body from messages where phone_hash=$1 and direction='out' order by seq`, [phoneHash(P)])).map((x) => x.body);
  let o = await outs();
  assert.equal(o[0], "Bonjour Michel, je suis LEMO, le moteur d'analyse émotionnelle en temps réel : avant, pendant et après chaque expérience. Je vous ai préparé une démo.");
  assert.equal(o[1], `${r.moment_question}\n\n_Vos réponses restent confidentielles. Écrivez STOP à tout moment pour tout arrêter._\n_Pressé ? Touchez « Réponse rapide » : LEMO répond pour vous._`);
  // Récit court : la dernière question du compte
  await say(P, 'Bouchons');
  assert.match(await lastOut(P), /Une dernière question : avez-vous été prévenu à temps \?/);
  await say(P, 'Non');
  o = await outs();
  assert.ok(o.some((b) => b.startsWith('Merci ! Pour vous montrer ce que LEMO capte, prenons une situation type')), 'situation type du compte');
  assert.ok(o.some((b) => b.startsWith('_Voici un petit extrait de ce que pourrait recevoir Autoroute Test :_')), 'synthèse au nom du compte');
  const iOutro = o.indexOf('Voilà aussi ce qu’on peut faire : alerter vos usagers.');
  assert.ok(iOutro > 0, '« voilà aussi ce qu’on peut faire »');
  assert.equal(iOutro, o.length - 1, 'fin du test : pas de boutons après « voilà aussi ce qu’on peut faire »');
  // Bouton côté client (avis Google) : à tout le monde, son message à copier, puis le bouton, avant la synthèse
  const rc = await one('select * from relances where id=$1', [r.id]);
  await post(`/relances/${r.id}/guided`, { org: rc.org, first_name: rc.first_name, pain: rc.pain, moment_question: rc.moment_question, objective: rc.objective, last_question: rc.last_question, example_story: rc.example_story, quick_answer: rc.quick_answer, outro: rc.outro, cta_text: 'Merci ! Partagez votre expérience sur Google.', cta_label: 'Laisser un avis', cta_url: `${base}/avis-demo`, cta_echo: 'on', action: 'save' });
  const C = '33600999558';
  await fetch(`${base}/i/evt?k=continue&r=AUTORO&n=Avis`, { method: 'POST' });
  await say(C, "Bonjour LEMO, c'est Avis. Je souhaite tester la démo LEMO pour Autoroute Test.");
  await say(C, 'Trajet du matin vers Genève, gros bouchon à Annemasse sans aucune alerte avant de partir, quarante minutes perdues et une réunion ratée, j’aurais aimé être prévenu.');
  await say(C, 'Non, jamais prévenu.');
  const c = (await query(`select body from messages where phone_hash=$1 and direction='out' order by seq`, [phoneHash(C)])).map((x) => x.body);
  const iCopy = c.indexOf('Voici votre avis, mis au propre : ce sont vos mots, rien n’a changé sur le fond.');
  assert.ok(iCopy > 0, 'avis mis au propre annoncé');
  assert.equal(c[iCopy + 1], 'Trajet du matin vers Genève, gros bouchon à Annemasse sans aucune alerte avant de partir, quarante minutes perdues et une réunion ratée, j’aurais aimé être prévenu. Non, jamais prévenu.');
  const avisUrl = c[iCopy + 2].match(/\[Laisser un avis\] (\S+)$/)[1];
  assert.match(c[iCopy + 2], /^Merci ! Partagez votre expérience sur Google\./);
  assert.ok(c[iCopy + 3].startsWith('_Voici un petit extrait de ce que pourrait recevoir Autoroute Test'), 'puis la synthèse');
  const avisPage = await fetch(`${base}/avis/${avisUrl.split('/avis/')[1]}`).then((x) => x.text());
  assert.match(avisPage, /Copier mon avis et ouvrir Google/);
  assert.match(avisPage, /quarante minutes perdues/);
  assert.ok(avisPage.includes(`${base}/avis-demo`), 'puis la page Google du magasin');
  assert.match(await fetch(`${base}/avis-demo`).then((x) => x.text()), /aucun avis n’est publié/);
  // Message d'arrivée « Je souhaite laisser un avis sur … » : reconnu, même démo
  await say('33600999559', "Bonjour LEMO, c'est Zia. Je souhaite laisser un avis sur Autoroute Test.");
  assert.equal((await one('select r.code from members m join relances r on r.id=m.relance_id where m.phone_hash=$1', [phoneHash('33600999559')])).code, 'AUTORO');
  // Mode avis : deux portes (noter en 1 clic / dicter), pas de relance, un seul message « avis prêt »
  await post('/relances/guided', { org: 'Magasin Test', pain: 'Avoir plus d’avis Google après le passage en magasin.', moment_question: 'Imaginez : vous sortez du magasin et scannez le QR code « Laissez-nous un avis ».', objective: 'x', last_question: 'y ?', example_story: 'z', quick_answer: 'Super conseil, un peu d’attente en caisse.', outro: 'Fin du test.', cta_text: 'Merci ! Notez-nous en 1 clic :', cta_label: 'Noter sur Google', cta_url: `${base}/avis-demo`, review_mode: 'on', action: 'save' });
  const rv = await one(`select * from relances where org='Magasin Test'`);
  assert.equal(rv.review_mode, true);
  const V = '33600999560';
  await fetch(`${base}/i/evt?k=continue&r=${rv.code}&n=Rev`, { method: 'POST' });
  await say(V, "Bonjour LEMO, c'est Rev. Je souhaite laisser un avis sur Magasin Test.");
  let v = (await query(`select body from messages where phone_hash=$1 and direction='out' order by seq`, [phoneHash(V)])).map((x) => x.body);
  assert.equal(v.length, 3, 'trois messages : accueil + mise en situation, noter en 1 clic, dicter');
  assert.match(v[0], /Je vous ai préparé une démo\.\n\nImaginez : vous sortez du magasin/);
  assert.match(v[1], /^Merci ! Notez-nous en 1 clic :\n\[Noter sur Google\] .*\/avis-demo$/);
  assert.match(v[2], /^Envie d’en dire plus \? Dictez votre avis en vocal/);
  await say(V, 'euh du coup le vendeur était super, il m’a bien conseillé, par contre un peu d’attente en caisse');
  v = (await query(`select body from messages where phone_hash=$1 and direction='out' order by seq`, [phoneHash(V)])).map((x) => x.body);
  assert.doesNotMatch(v.join('\n'), /dernière question|Voici votre avis, mis au propre/);
  const iReady = v.findIndex((b) => b.startsWith('Votre avis est prêt. Touchez le bouton'));
  assert.ok(iReady > 0 && /\[Publier mon avis\] \S+\/avis\/\S+$/.test(v[iReady]), 'un seul message avec le bouton');
  assert.ok(v[iReady + 1].startsWith('_Voici un petit extrait de ce que pourrait recevoir Magasin Test'));
  assert.equal(v.at(-1), 'Fin du test.');
  // Retours produits : message d'engagement tel quel, « Bien reçu ! », puis la liste après chaque retour ; le choix range sans répondre
  await post('/relances/guided', { org: 'Montagne Test', pain: 'Testeurs produits pendant un séminaire.', moment_question: 'x', objective: 'x', last_question: 'x ?', example_story: 'x', quick_answer: 'x', outro: 'x', feedback_mode: 'on', products: 'Xplore Core SS28 | Bâtons Xplore Core\nAll Season SS28 | Bâtons All Season', wa_message: 'Je teste les produits Montagne lors du séminaire interne et valide mon engagement afin de partager mes retours aux ingénieurs sur ce canal.', cta_text: 'Bien reçu ! Vous pouvez dès maintenant partager vos observations sur les produits Montagne.', action: 'save' });
  const rf = await one(`select * from relances where org='Montagne Test'`);
  assert.equal(rf.feedback_mode, true);
  assert.equal(rf.products.length, 2);
  const fbPage = await fetch(`${base}/r/${rf.code}`, { headers: { 'user-agent': 'Mozilla/5.0 (iPhone)' } }).then((x) => x.text());
  assert.match(fbPage, /"text":"Je teste les produits Montagne lors du séminaire interne[^"]*","nocode":true/);
  // Message d'engagement libre (sans « Je teste les produits »), reconnu tel quel, même sans point final
  await query(`update relances set wa_message='Je participe au test interne des produits Montagne et m’engage à partager mes retours' where id=$1`, [rf.id]);
  await say('33600999562', 'Je participe au test interne des produits Montagne et m’engage à partager mes retours.');
  assert.equal(await lastOut('33600999562'), 'Bien reçu ! Vous pouvez dès maintenant partager vos observations sur les produits Montagne.');
  await query(`update relances set wa_message='Je teste les produits Montagne lors du séminaire interne et valide mon engagement afin de partager mes retours aux ingénieurs sur ce canal.' where id=$1`, [rf.id]);
  const T = '33600999561';
  await say(T, 'Je teste les produits Montagne lors du séminaire interne et valide mon engagement afin de partager mes retours aux ingénieurs sur ce canal.', { profileName: 'Testeur Un' });
  assert.equal(await lastOut(T), 'Bien reçu ! Vous pouvez dès maintenant partager vos observations sur les produits Montagne.');
  await say(T, 'Le serrage glisse dans la descente.');
  assert.equal(await lastOut(T), 'x', 'accusé de réception = champ 6 de la relance');
  const nOut = (await query(`select count(*)::int as n from messages where phone_hash=$1 and direction='out'`, [phoneHash(T)]))[0].n;
  await say(T, 'All Season SS28', { buttonId: 'prod_2' });
  assert.equal((await query(`select count(*)::int as n from messages where phone_hash=$1 and direction='out'`, [phoneHash(T)]))[0].n, nOut, 'pas de réponse après le choix');
  // Avec un message après le choix
  await query(`update relances set choice_ack='Merci, votre retour a bien été reçu ! 🙂', list_button='Choisir le ski' where id=$1`, [rf.id]);
  await say(T, 'Les carres accrochent bien.');
  await say(T, 'Xplore Core SS28', { buttonId: 'prod_1' });
  assert.equal(await lastOut(T), 'Merci, votre retour a bien été reçu ! 🙂');
  await query(`update relances set choice_ack=null, list_button=null where id=$1`, [rf.id]);
  const fa = (await one('select scenario_answers from members where phone_hash=$1', [phoneHash(T)])).scenario_answers;
  assert.deepEqual(fa.map((a) => [a.product, a.answer]), [['All Season SS28', 'Le serrage glisse dans la descente.'], ['Xplore Core SS28', 'Les carres accrochent bien.']]);
  assert.match(await fetch(`${base}/relances`, { headers: { cookie } }).then((x) => x.text()), /All Season SS28 :<\/strong> Le serrage glisse dans la descente\./);
  const tp = await fetch(`${base}/tests-produits`, { headers: { cookie } }).then((x) => x.text());
  assert.match(tp, /Tests personnalisés[\s\S]*Montagne Test[\s\S]*Retours produits[\s\S]*Le parcours[\s\S]*Je teste les produits Montagne[\s\S]*All Season SS28 · 1[\s\S]*Le serrage glisse/);
  assert.match(tp, /Autoroute Test[\s\S]*Démo personnalisée[\s\S]*Une dernière question : Avez-vous été prévenu à temps/);
  // Scénario à boutons (vitrine) : lancé par un message d'arrivée libre, affiché dans Tests personnalisés
  await query(`insert into relances (code, org, first_name, audience, moment_question, campaign_title, campaign_subject, campaign_question, mode, scenario_ready, showcase, wa_message, outro, scenario)
    values ('TERRIT','Territoire Test','Louis','les commerçants','','','','','scenario',true,true,'Je suis commerçant ami de la course et souhaite recevoir les infos','Bilan pour la mairie.',$1)`,
    [JSON.stringify([{ kind: 'message', text: 'Bienvenue dans le réseau.' }, { kind: 'buttons', when: 'J-2', text: 'Info : rue fermée jeudi.', options: ['C’est noté', 'Je relaie l’info'] }, { kind: 'question', text: 'Comment ça se passe devant chez vous ?' }])]);
  const S = '33600999563';
  await say(S, 'Je suis commerçant ami de la course et souhaite recevoir les infos', { profileName: 'Boulanger' });
  let so = (await query(`select body from messages where phone_hash=$1 and direction='out' order by seq`, [phoneHash(S)])).map((x) => x.body);
  assert.equal(so[0], 'Bienvenue dans le réseau.');
  assert.match(so[1], /^_J-2_\nInfo : rue fermée jeudi\./);
  await say(S, 'Je relaie l’info', { buttonId: 'scn_1_1' });
  assert.equal(await lastOut(S), 'Comment ça se passe devant chez vous ?');
  const tp2 = await fetch(`${base}/tests-produits`, { headers: { cookie } }).then((x) => x.text());
  assert.match(tp2, /Territoire Test[\s\S]*Scénario à boutons[\s\S]*Message avec boutons · J-2[\s\S]*\[C’est noté\] \[Je relaie l’info\][\s\S]*Je relaie l’info/);
  // Retours produits en deux étapes, avec attente : messages regroupés, famille puis produit, page « Autres… », « À classer »
  process.env.FEEDBACK_SECOND_MS = '5';
  const famLines = ['Bâtons : Bâton Alpi Carbon', ...Array.from({ length: 11 }, (_, k) => `Bâtons : Bâton Test ${k + 2}`), 'Sacs à dos : Sac Rando 18 L', 'Textile : Gants Alpi Pro'].join('\n');
  await post('/relances/guided', { org: 'Familles Test', pain: 'Test 30 produits.', moment_question: 'x', objective: 'x', last_question: 'x ?', example_story: 'x', quick_answer: 'x', outro: 'Merci ! De quel produit parlez-vous ? Choisissez d’abord la famille.', feedback_mode: 'on', feedback_wait_s: '60', products: famLines, wa_message: 'Je participe au test familles et m’engage à partager mes retours', cta_text: 'Bien reçu ! Vos retours ici.', action: 'save' });
  const rq = await one(`select * from relances where org='Familles Test'`);
  assert.equal(rq.products.filter((p) => p.family === 'Bâtons').length, 12);
  const Q2 = '33600999564';
  await say(Q2, 'Je participe au test familles et m’engage à partager mes retours');
  assert.equal(await lastOut(Q2), 'Bien reçu ! Vos retours ici.');
  await say(Q2, 'La poignée glisse.');
  await say(Q2, 'Et la dragonne frotte.');
  assert.equal(await lastOut(Q2), 'Bien reçu ! Vos retours ici.', 'rien pendant l’attente');
  await new Promise((ok) => setTimeout(ok, 500));
  assert.equal(await lastOut(Q2), 'Merci ! De quel produit parlez-vous ? Choisissez d’abord la famille.');
  await say(Q2, 'Bâtons', { buttonId: 'fam_1' });
  assert.equal(await lastOut(Q2), 'Quel produit, parmi les bâtons ?');
  await say(Q2, 'Autres bâtons…', { buttonId: 'more_1' });
  assert.equal(await lastOut(Q2), 'Les autres bâtons :');
  await say(Q2, 'Bâton Test 12', { buttonId: 'p_1_12' });
  assert.equal(await lastOut(Q2), 'Merci, votre retour est bien enregistré pour Bâton Test 12.');
  let qa = (await one('select scenario_answers, fb_batch from members where phone_hash=$1', [phoneHash(Q2)]));
  assert.deepEqual(qa.scenario_answers.map((a) => [a.family, a.product, a.answer]), [['Bâtons', 'Bâton Test 12', 'La poignée glisse.\nEt la dragonne frotte.']]);
  assert.equal(qa.fb_batch, null);
  // Sans choix sous 10 minutes : « À classer », sans message
  await say(Q2, 'Le sac est trop court.');
  await new Promise((ok) => setTimeout(ok, 450));
  const before = (await query(`select count(*)::int as n from messages where phone_hash=$1 and direction='out'`, [phoneHash(Q2)]))[0].n;
  await new Promise((ok) => setTimeout(ok, 3200));
  assert.equal((await query(`select count(*)::int as n from messages where phone_hash=$1 and direction='out'`, [phoneHash(Q2)]))[0].n, before, 'pas de relance');
  qa = await one('select scenario_answers from members where phone_hash=$1', [phoneHash(Q2)]);
  assert.equal(qa.scenario_answers.at(-1).product, 'À classer');
  // Avec un formulaire WhatsApp (Flow) : un seul écran, le produit choisi dans le menu déroulant
  await query(`update relances set flow_id='999', outro='Merci ! De quel produit parlez-vous ?' where id=$1`, [rq.id]);
  await say(Q2, 'Les bretelles serrent.');
  await new Promise((ok) => setTimeout(ok, 450));
  assert.equal(await lastOut(Q2), 'Merci ! De quel produit parlez-vous ?\n[Choisir le produit]');
  await say(Q2, 'Formulaire envoyé', { flow: { produit: 'prod_13' } });
  assert.equal(await lastOut(Q2), 'Merci, votre retour est bien enregistré pour Sac Rando 18 L.');
  qa = await one('select scenario_answers from members where phone_hash=$1', [phoneHash(Q2)]);
  assert.deepEqual([qa.scenario_answers.at(-1).family, qa.scenario_answers.at(-1).product], ['Sacs à dos', 'Sac Rando 18 L']);
  delete process.env.FEEDBACK_SECOND_MS;
  // « Réponse rapide » : réponse type, synthèse directe, fin
  const Q = '33600999557';
  await fetch(`${base}/i/evt?k=continue&r=AUTORO&n=Rapide`, { method: 'POST' });
  await say(Q, "Bonjour LEMO, c'est Rapide. Je souhaite tester la démo LEMO pour Autoroute Test.");
  await say(Q, 'Réponse rapide', { buttonId: 'quick_answer' });
  const q = (await query(`select body from messages where phone_hash=$1 and direction='out' order by seq`, [phoneHash(Q)])).map((x) => x.body);
  const r2 = await one('select quick_answer from relances where id=$1', [r.id]);
  assert.ok(q.includes(`Voici une réponse type, comme si vous l’aviez envoyée :\n\n_« ${r2.quick_answer} »_`));
  assert.doesNotMatch(q.join('\n'), /dernière question/);
  assert.ok(q.some((b) => b.startsWith('_Voici un petit extrait de ce que pourrait recevoir Autoroute Test')));
  assert.equal(q.at(-1), 'Voilà aussi ce qu’on peut faire : alerter vos usagers.');
  // Sans prénom noté : le nom du compte dans le message suffit
  await say('33600999556', "Bonjour LEMO, c'est Lou. Je souhaite tester la démo LEMO pour Autoroute Test.");
  assert.match((await lastOut('33600999556')), /^Repensez|Autoroute Test/);
  assert.equal((await one('select r.code from members m join relances r on r.id=m.relance_id where m.phone_hash=$1', [phoneHash('33600999556')])).code, 'AUTORO');
  // CRM : une carte par compte, avec les personnes
  const list = await fetch(`${base}/relances`, { headers: { cookie } }).then((x) => x.text());
  assert.match(list, /Autoroute Test[\s\S]*3 terminées[\s\S]*Michel[\s\S]*Démo terminée/);
  assert.match(list, /Michel <span[^>]*>· Michel Dupont<\/span>/, 'nom du profil WhatsApp');
  assert.doesNotMatch(await fetch(`${base}/prospection?f=all`, { headers: { cookie } }).then((x) => x.text()), /Michel/, 'pas en Prospection');
});

test('Deal en cours : vignettes, fonctionnalités cochées, colonnes, chaque entreprise ne voit que les siennes', async () => {
  const signIn = async (email, password) =>
    (await fetch(`${base}/login`, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ email, password }) })).headers.get('set-cookie').split(';')[0];
  const ca = await signIn('a@test.fr', 'motdepasse-test');
  const cb = await signIn('b@test.fr', 'motdepasse-autre');
  const post = (path, body, cookie = ca) => fetch(`${base}${path}`, { method: 'POST', headers: { cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  // Sans session : renvoyé vers la connexion.
  assert.equal((await fetch(`${base}/deals`, { redirect: 'manual' })).status, 302);
  // Les trois onglets sont dans le menu, avec le groupe DEMO LEMO WhatsApp.
  const nav = await fetch(`${base}/prospection`, { headers: { cookie: ca } }).then((r) => r.text());
  for (const label of ['Wording pull and push', 'DEMO LEMO WhatsApp', 'Deal en cours', 'Vidéo']) assert.ok(nav.includes(label), label);
  assert.match(await fetch(`${base}/video`, { headers: { cookie: ca } }).then((r) => r.text()), /générateur de vidéos/);
  assert.equal((await fetch(`${base}/wording`, { headers: { cookie: ca } })).status, 200);

  assert.equal((await post('/deals/api', { name: '  ' })).status, 400);
  const utmb = await post('/deals/api', { name: 'UTMB', stage: 'en_cours' }).then((r) => r.json());
  const zag = await post('/deals/api', { name: 'Zag <script>', stage: 'inconnu' }).then((r) => r.json());
  assert.equal(utmb.stage, 'en_cours');
  assert.equal(zag.stage, 'a_faire', 'colonne inconnue : À faire par défaut');

  const upd = await post(`/deals/api/${utmb.id}`, { features: [{ label: 'Lien démo live', done: true }, { label: 'Enquête après épreuve', done: false }], note: 'Louis' }).then((r) => r.json());
  assert.equal(upd.features.length, 2);
  assert.equal(upd.features.filter((f) => f.done).length, 1);
  assert.equal(upd.note, 'Louis');
  const moved = await post(`/deals/api/${utmb.id}`, { stage: 'termine', position: 3.5 }).then((r) => r.json());
  assert.equal(moved.stage, 'termine');
  assert.equal(moved.position, 3.5);

  // La page contient les données, sans qu'un nom puisse fermer la balise script.
  const page = await fetch(`${base}/deals`, { headers: { cookie: ca } }).then((r) => r.text());
  assert.ok(page.includes('Lien démo live'));
  assert.ok(!page.includes('Zag <script>'));

  // Une autre entreprise ne voit ni ne modifie ces vignettes.
  const other = await fetch(`${base}/deals`, { headers: { cookie: cb } }).then((r) => r.text());
  assert.ok(!other.includes('UTMB'));
  assert.equal((await post(`/deals/api/${utmb.id}`, { name: 'Piraté' }, cb)).status, 404);
  assert.equal((await post(`/deals/api/${utmb.id}/delete`, {}, cb)).status, 404);
  assert.equal((await post('/deals/api/pas-un-id', { name: 'x' })).status, 404);

  assert.equal((await post(`/deals/api/${zag.id}/delete`, {})).status, 200);
  assert.equal((await one('select count(*)::int as n from deals where company_id=$1', [company.id])).n, 1);
});

test('ski test ZAG : QR, niveau, taille, ressenti vocal, conseil de taille, fiche magasin, deuxième paire', async () => {
  const { skiOptIn, SKIS } = await import('../src/skitest.js');
  const P = '33655500011';
  await deliver(fakeInbound({ phone: P, text: skiOptIn(SKIS[1]), profileName: 'Pierre Martin' }));
  assert.match(await lastOut(P), /SLAP 92\* en \*178 cm.*niveau/s);
  await deliver(fakeInbound({ phone: P, text: 'Intermédiaire', buttonId: 'lvl_2' }));
  assert.match(await lastOut(P), /taille/);
  await say(P, '1m75');
  assert.match(await lastOut(P), /Bonne descente/);
  await say(P, "Franchement j'avais du mal à le faire tourner dans les bosses", { audio: true });
  const t = await one(`select * from ski_tests where phone_hash=$1`, [phoneHash(P)]);
  assert.equal(t.state, 'awaiting_choice');
  assert.equal(t.height_cm, 175);
  assert.equal(t.reco_length, 171); // intermédiaire de 1,75 m : idéal 167 cm, longueur disponible juste en dessous du 178
  const out = await lastOut(P);
  assert.match(out, /Merci Pierre.*un peu long pour vous.*171 cm/s);
  await deliver(fakeInbound({ phone: P, text: 'Réserver un essai', buttonId: 'ski_book' }));
  assert.match(await lastOut(P), /recontacte sur ce numéro/);
  // Deuxième paire : pas de nouvelles questions
  await say(P, skiOptIn(SKIS[3]));
  assert.match(await lastOut(P), /C'est parti pour le \*SLAP 100\*/);
  await say(P, 'Génial, parfait, je veux le même');
  assert.match(await lastOut(P), /vous a plu/);
  // Page CRM
  const login = await fetch(`${base}/login`, { method: 'POST', body: new URLSearchParams({ email: 'a@test.fr', password: 'motdepasse-test' }), redirect: 'manual' });
  const cookie = login.headers.get('set-cookie')?.split(';')[0];
  const html = await (await fetch(`${base}/ski-test`, { headers: { cookie } })).text();
  assert.match(html, /Pierre Martin/);
  assert.match(html, /Veut passer au magasin/);
  assert.equal((await fetch(`${base}/ski-test/qr/0.png`, { headers: { cookie } })).headers.get('content-type'), 'image/png');
});

test('démo plateforme Simond : participants fictifs, ajout, relance, informer, clôture, données réelles', async () => {
  const cookie = (await fetch(`${base}/login`, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ email: 'a@test.fr', password: 'motdepasse-test' }) })).headers.get('set-cookie').split(';')[0];
  const H = { cookie, 'Content-Type': 'application/json' };
  let html = await (await fetch(`${base}/simond`, { headers: { cookie } })).text();
  assert.match(html, /Paul.*Martin/s);
  assert.match(html, /Inactif 38 j/);
  const r = await fetch(`${base}/simond/participants`, { method: 'POST', headers: H, body: JSON.stringify({ first_name: 'Margaux', last_name: 'Test', phone: '06 99 88 77 66', grp: 'Ingénieurs' }) });
  const p = await r.json();
  assert.equal(p.phone, '33699887766');
  assert.equal((await fetch(`${base}/simond/participants/${p.id}/relance`, { method: 'POST', headers: H })).status, 200);
  const lucas = await one(`select id from simond_demo_participants where first_name='Lucas'`);
  await fetch(`${base}/simond/participants/${lucas.id}/relance`, { method: 'POST', headers: H });
  html = await (await fetch(`${base}/simond`, { headers: { cookie } })).text();
  assert.match(html, /Margaux<\/strong>|Margaux Test|Margaux/);
  assert.match(html, /Relancé le/);
  await fetch(`${base}/simond/close`, { method: 'POST', headers: H, body: JSON.stringify({ closed: true }) });
  assert.match(await (await fetch(`${base}/simond`, { headers: { cookie } })).text(), /Clôturée le/);
  await fetch(`${base}/simond/reset`, { method: 'POST', headers: H });
  assert.doesNotMatch(await (await fetch(`${base}/simond`, { headers: { cookie } })).text(), /Margaux Test/);
});
