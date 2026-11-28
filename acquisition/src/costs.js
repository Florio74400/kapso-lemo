// Page Coûts : ce que LEMO coûte ce mois-ci.
//  - IA (API Claude) : chaque appel est enregistré avec ses jetons et son coût réel (table llm_usage).
//  - WhatsApp (Kapso) : messages envoyés par le numéro LEMO ce mois-ci, face à l'allocation gratuite
//    (1 000 messages de service par mois et par numéro chez Meta), plus les frais réellement enregistrés par Kapso.
import { query, one } from './db.js';
import { config } from './config.js';

export const WHATSAPP_FREE = Number(process.env.WHATSAPP_FREE_MESSAGES || 1000);
export const WHATSAPP_RATE_USD = Number(process.env.WHATSAPP_RATE_USD || 0.03); // tarif constaté par message au-delà (service, France)

function monthStart(d = new Date()) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}

// Frais WhatsApp enregistrés par Kapso pour le compte LEMO (API plateforme). null si indisponible.
async function kapsoCharges(from, to) {
  const waba = process.env.KAPSO_WABA_ID;
  if (!waba || !config.kapsoApiKey) return null;
  try {
    const url = `https://api.kapso.ai/platform/v1/whatsapp/accounts/${encodeURIComponent(waba)}/usage?start_time=${encodeURIComponent(from.toISOString())}&end_time=${encodeURIComponent(to.toISOString())}`;
    const res = await fetch(url, { headers: { 'X-API-Key': config.kapsoApiKey }, signal: AbortSignal.timeout(6000) });
    if (!res.ok) {
      console.warn(`[coûts] API Kapso usage : HTTP ${res.status}`);
      return null;
    }
    const json = await res.json();
    const msg = (json.data?.breakdown || []).find((b) => b.usage_kind === 'messaging');
    return { usd: (json.data?.totals?.customer_charge_micro_usd || 0) / 1e6, billable: msg?.billable_messages ?? null };
  } catch (err) {
    console.warn('[coûts] API Kapso usage :', err.message);
    return null;
  }
}

export async function costReport(now = new Date()) {
  const from = monthStart(now);
  const ai = await one(
    `select count(*)::int as calls, coalesce(sum(cost_micro_usd),0)::bigint as micro, coalesce(sum(input_tokens),0)::bigint as input, coalesce(sum(output_tokens),0)::bigint as output
     from llm_usage where created_at >= $1`, [from],
  );
  const byPurpose = await query(
    `select purpose, count(*)::int as calls, coalesce(sum(cost_micro_usd),0)::bigint as micro from llm_usage where created_at >= $1 group by purpose order by micro desc`, [from],
  );
  const allTime = await one(`select count(*)::int as calls, coalesce(sum(cost_micro_usd),0)::bigint as micro, min(created_at) as since from llm_usage`);
  const demos = (await one(`select count(*)::int as n from members where report is not null and updated_at >= $1`, [from])).n;
  const wa = await one(
    `select count(*) filter (where direction='out')::int as sent, count(*) filter (where direction='in')::int as received from messages where created_at >= $1`, [from],
  );
  const over = Math.max(0, wa.sent - WHATSAPP_FREE);
  const kapso = await kapsoCharges(from, now);
  const aiUsd = Number(ai.micro) / 1e6;
  const waEstimate = over * WHATSAPP_RATE_USD;
  return {
    month: from.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' }),
    ai: { calls: ai.calls, usd: aiUsd, input: Number(ai.input), output: Number(ai.output), byPurpose: byPurpose.map((r) => ({ ...r, usd: Number(r.micro) / 1e6 })) },
    allTime: { calls: allTime.calls, usd: Number(allTime.micro) / 1e6, since: allTime.since },
    demos, perDemo: demos ? aiUsd / demos : null,
    whatsapp: { sent: wa.sent, received: wa.received, free: WHATSAPP_FREE, over, rate: WHATSAPP_RATE_USD, estimate: waEstimate, kapso },
    total: aiUsd + (kapso ? kapso.usd : waEstimate),
  };
}
