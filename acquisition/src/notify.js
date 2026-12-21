// Alerte au fondateur à chaque parcours terminé, hors WhatsApp (pour ne pas mélanger avec ses propres tests).
// Deux canaux, activés par variables d'environnement :
//  - NTFY_TOPIC : notification push sur le téléphone via l'appli gratuite ntfy (sans compte). Le sujet est secret.
//  - RESEND_API_KEY + adresse saisie dans Réglages (ou ALERT_EMAIL) : e-mail via Resend (ALERT_FROM optionnel).
// Contenu volontairement minimal (prénom, qui l'a invité, lien vers le CRM) : aucun détail confié par la personne.
import { config } from './config.js';
import { one } from './db.js';

export async function notifyNewFeedback({ firstName, inviter, org }) {
  const title = `Démo LEMO : ${firstName || 'quelqu’un'}${org ? ` (${org})` : ''} a terminé son parcours`;
  const body = `${firstName || 'Quelqu’un'}${inviter ? `, invité par ${inviter},` : ''} a terminé la démo. Sa fiche vous attend dans ${org ? 'Relances' : 'Prospection'}.`;
  return send({ title, body, link: `${config.publicUrl}/${org ? 'relances' : 'prospection'}`, tag: 'speech_balloon' });
}

// Relance : le prospect vient d'ouvrir sa démo sur WhatsApp.
export async function notifyDemoStarted({ firstName, org }) {
  const title = `Démo LEMO : ${firstName || 'quelqu’un'}${org ? ` (${org})` : ''} a commencé la démo`;
  return send({ title, body: `${firstName || 'Votre contact'} vient d'ouvrir la démo sur WhatsApp.`, link: `${config.publicUrl}/relances`, tag: 'eyes' });
}

// Démo générique : la personne a demandé à être recontactée (son numéro est sur sa fiche).
export async function notifyContactRequest({ firstName }) {
  const title = `Démo LEMO : ${firstName || 'quelqu’un'} veut être recontacté`;
  return send({ title, body: `${firstName || 'Quelqu’un'} a demandé à être recontacté par la team LEMO. Son numéro est sur sa fiche dans Prospection.`, link: `${config.publicUrl}/prospection`, tag: 'telephone_receiver' });
}

// Ski test ZAG : la fiche part au chef de magasin dès que le skieur a donné son ressenti.
export async function notifyStoreCard({ title, body }) {
  return send({ title, body, link: `${config.publicUrl}/ski-test`, tag: 'ski' });
}

async function send({ title, body, link, tag }) {
  const jobs = [];
  if (process.env.NTFY_TOPIC) {
    jobs.push(
      fetch('https://ntfy.sh/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: process.env.NTFY_TOPIC.trim(), title, message: body, click: link, tags: [tag] }),
      }).then((r) => { if (!r.ok) throw new Error(`ntfy ${r.status}`); }),
    );
  }
  // Adresse : celle des Réglages du CRM, sinon la variable ALERT_EMAIL.
  const alertEmail = (await one('select alert_email from companies where alert_email is not null order by created_at limit 1').catch(() => null))?.alert_email || process.env.ALERT_EMAIL;
  if (process.env.RESEND_API_KEY && alertEmail) {
    jobs.push(
      fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY.trim()}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: process.env.ALERT_FROM || 'LEMO <onboarding@resend.dev>',
          to: alertEmail.trim(),
          subject: title,
          text: `${body}\n\n${link}`,
        }),
      }).then((r) => { if (!r.ok) throw new Error(`resend ${r.status}`); }),
    );
  }
  const results = await Promise.allSettled(jobs);
  for (const r of results) if (r.status === 'rejected') console.error('[alerte]', r.reason?.message);
  return jobs.length;
}
