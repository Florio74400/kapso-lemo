// Deal en cours : les données. Chaque entreprise ne voit que ses propres vignettes.
import crypto from 'node:crypto';
import { query, one } from './db.js';

export const DEAL_STAGES = [
  { id: 'a_faire', label: 'À faire' },
  { id: 'en_cours', label: 'En cours' },
  { id: 'termine', label: 'Terminé · à recontacter' },
];
const isStage = (s) => DEAL_STAGES.some((x) => x.id === s);
const line = (s, max) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const text = (s, max) => String(s ?? '').replace(/\r/g, '').trim().slice(0, max);

function cleanFeatures(v) {
  if (!Array.isArray(v)) return null;
  return v
    .slice(0, 60)
    .map((f) => ({ id: line(f?.id, 40) || crypto.randomUUID().slice(0, 8), label: line(f?.label, 200), done: Boolean(f?.done) }))
    .filter((f) => f.label);
}

const shape = (r) => ({
  id: r.id,
  name: r.name,
  stage: r.stage,
  position: Number(r.position),
  note: r.note || '',
  features: typeof r.features === 'string' ? JSON.parse(r.features) : r.features || [],
  updated_at: r.updated_at,
});

export async function listDeals(companyId) {
  return (await query('select * from deals where company_id=$1 order by position, created_at', [companyId])).map(shape);
}

export async function createDeal(companyId, body) {
  const name = line(body?.name, 120);
  if (!name) return null;
  const stage = isStage(body?.stage) ? body.stage : 'a_faire';
  const { p } = await one('select coalesce(max(position), 0) + 1 as p from deals where company_id=$1 and stage=$2', [companyId, stage]);
  const row = await one('insert into deals (id, company_id, name, stage, position) values ($1, $2, $3, $4, $5) returning *', [crypto.randomUUID(), companyId, name, stage, Number(p)]);
  return shape(row);
}

export async function updateDeal(companyId, id, body) {
  const sets = [];
  const params = [id, companyId];
  const add = (col, val, cast = '') => {
    params.push(val);
    sets.push(`${col}=$${params.length}${cast}`);
  };
  if (body?.name !== undefined) {
    const name = line(body.name, 120);
    if (name) add('name', name);
  }
  if (isStage(body?.stage)) add('stage', body.stage);
  if (Number.isFinite(body?.position)) add('position', body.position);
  if (body?.note !== undefined) add('note', text(body.note, 4000) || null);
  const features = cleanFeatures(body?.features);
  if (features) add('features', JSON.stringify(features), '::jsonb');
  if (!sets.length) return listOne(companyId, id);
  const row = await one(`update deals set ${sets.join(', ')}, updated_at=now() where id=$1 and company_id=$2 returning *`, params);
  return row ? shape(row) : null;
}

async function listOne(companyId, id) {
  const row = await one('select * from deals where id=$1 and company_id=$2', [id, companyId]);
  return row ? shape(row) : null;
}

export async function deleteDeal(companyId, id) {
  const row = await one('delete from deals where id=$1 and company_id=$2 returning id', [id, companyId]);
  return Boolean(row);
}

export const isUuid = (s) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(s));
