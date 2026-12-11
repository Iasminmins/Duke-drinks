import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { resolverHost, slugReservado } from "@/lib/host";
import { COOKIE, lerToken } from "./sessao";
import { comTenant, poolPlataforma, um } from "./db";

export interface Tenant {
  id: string;
  slug: string;
  tipo: string;
  plano: string;
  status: "trial" | "ativo" | "suspenso" | "cancelado";
  trialAte: string | null;
  pagoAte: string | null;
}

export interface Situacao {
  liberado: boolean;
  status: Tenant["status"];
  /** dias de teste ou de assinatura que ainda restam (quando faz sentido) */
  diasRestantes: number | null;
  motivo?: string;
}

/** dias de tolerância depois do vencimento antes de bloquear */
const CARENCIA_DIAS = 7;
const DIA = 24 * 3600 * 1000;

export function situacao(t: Tenant): Situacao {
  const agora = Date.now();
  const dias = (iso: string | null) => (iso ? Math.ceil((new Date(iso).getTime() - agora) / DIA) : null);
  if (t.status === "cancelado") return { liberado: false, status: t.status, diasRestantes: null, motivo: "Conta cancelada." };
  if (t.status === "suspenso") return { liberado: false, status: t.status, diasRestantes: null, motivo: "Acesso suspenso." };
  if (t.status === "trial") {
    const d = dias(t.trialAte);
    if (d !== null && d <= -CARENCIA_DIAS) {
      return { liberado: false, status: t.status, diasRestantes: 0, motivo: "O teste e o prazo de regularização terminaram. Pague a assinatura para liberar o acesso novamente." };
    }
    if (d !== null && d <= 0) {
      return {
        liberado: true,
        status: t.status,
        diasRestantes: Math.max(1, CARENCIA_DIAS + d),
        motivo: "O teste terminou; este é o prazo de tolerância para pagar a primeira assinatura.",
      };
    }
    return { liberado: true, status: t.status, diasRestantes: d };
  }
  const d = dias(t.pagoAte);
  if (d !== null && d <= -CARENCIA_DIAS) {
    return { liberado: false, status: t.status, diasRestantes: d, motivo: "A assinatura venceu." };
  }
  return { liberado: true, status: t.status, diasRestantes: d };
}

const TENANT_SQL = `select id, slug, tipo, plano, status, trial_ate as "trialAte", pago_ate as "pagoAte" from tenants`;

// cache curto em memória: evita uma consulta extra por requisição
const g = globalThis as unknown as { __tenants?: Map<string, { t: Tenant | null; exp: number }> };
const memo = (g.__tenants ??= new Map());

export async function tenantPorSlug(slug: string): Promise<Tenant | null> {
  const k = slug.toLowerCase();
  const hit = memo.get(k);
  if (hit && hit.exp > Date.now()) return hit.t;
  const r = await poolPlataforma().query<Tenant>(`${TENANT_SQL} where slug = $1`, [k]);
  const t = r.rows[0] ?? null;
  memo.set(k, { t, exp: Date.now() + 30_000 });
  return t;
}

export async function tenantPorId(id: string): Promise<Tenant | null> {
  const hit = [...memo.values()].find((x) => x.t?.id === id && x.exp > Date.now());
  if (hit) return hit.t;
  const r = await poolPlataforma().query<Tenant>(`${TENANT_SQL} where id = $1`, [id]);
  const t = r.rows[0] ?? null;
  if (t) memo.set(t.slug.toLowerCase(), { t, exp: Date.now() + 30_000 });
  return t;
}

/**
 * Resolve a loja de um link público de comanda pelo token secreto.
 * A consulta de plataforma retorna apenas o ID do tenant; os dados da comanda continuam protegidos por RLS.
 */
export async function tenantPorTokenComanda(token: string): Promise<Tenant | null> {
  if (!/^[a-f0-9]{24}$/i.test(token)) return null;
  const r = await poolPlataforma().query<{ id: string }>(
    `select t.id from tenants t
     join comandas c on c.estabelecimento_id = t.id
     where c.token = $1 limit 1`,
    [token],
  );
  return r.rows[0] ? tenantPorId(r.rows[0].id) : null;
}

/** Resolve o estabelecimento pelo token do QR fixo do cartão físico. */
export async function tenantPorTokenCartao(token: string): Promise<Tenant | null> {
  if (!/^[a-f0-9]{24}$/i.test(token)) return null;
  const r = await poolPlataforma().query<{ id: string }>(
    `select t.id from tenants t
     join cartoes k on k.estabelecimento_id = t.id
     where k.token = $1 and k.ativo limit 1`,
    [token],
  );
  return r.rows[0] ? tenantPorId(r.rows[0].id) : null;
}

export async function marcaPorTokenPublico(token: string, origem: "comanda" | "cartao"): Promise<Marca | null> {
  const tenant = origem === "comanda" ? await tenantPorTokenComanda(token) : await tenantPorTokenCartao(token);
  if (!tenant) return null;
  const estabelecimento = await comTenant(tenant.id, () =>
    um<{ nome: string; logoUrl: string | null; cor: string; endereco: string }>(
      `select nome, logo_url as "logoUrl", cor_primaria as cor, endereco from estabelecimento limit 1`,
    ),
  );
  return estabelecimento ? { slug: tenant.slug, tipo: tenant.tipo, ...estabelecimento } : null;
}

/** Resolve a marca para uma página pública de consulta identificada pelo slug da loja. */
export async function marcaPorSlugPublico(slug: string): Promise<Marca | null> {
  const s = slug.trim().toLowerCase();
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(s) || slugReservado(s)) return null;
  const tenant = await tenantPorSlug(s);
  if (!tenant) return null;
  const estabelecimento = await comTenant(tenant.id, () =>
    um<{ nome: string; logoUrl: string | null; cor: string; endereco: string }>(
      `select nome, logo_url as "logoUrl", cor_primaria as cor, endereco from estabelecimento limit 1`,
    ),
  );
  return estabelecimento ? { slug: tenant.slug, tipo: tenant.tipo, ...estabelecimento } : null;
}

export function esquecerTenant(slug?: string) {
  if (slug) memo.delete(slug.toLowerCase());
  else memo.clear();
}

/**
 * No domínio principal, uma sessão assinada seleciona o negócio ativo.
 * Sem sessão, o endereço pertence à plataforma e não assume um cliente padrão.
 */
export async function tenantDoHost(host: string | null): Promise<{ plataforma: boolean; tenant: Tenant | null }> {
  const d = resolverHost(host);
  if (d.tipo === "plataforma") {
    const token = lerToken((await cookies()).get(COOKIE)?.value);
    const sessaoNegocio = token && token.papel !== "plataforma" && !token.tipo ? token : null;
    return { plataforma: true, tenant: sessaoNegocio ? await tenantPorId(sessaoNegocio.eid) : null };
  }
  return { plataforma: false, tenant: await tenantPorSlug(d.slug) };
}

export interface Marca {
  slug: string;
  tipo: string;
  nome: string;
  logoUrl: string | null;
  cor: string;
  endereco: string;
}

/** dados visuais do negócio para o layout (nome, logo, cor) — uma vez por requisição */
export const marcaDaRequisicao = cache(async (): Promise<{ plataforma: boolean; marca: Marca | null }> => {
  const h = await headers();
  const { plataforma, tenant } = await tenantDoHost(h.get("x-forwarded-host") ?? h.get("host"));
  if (!tenant) return { plataforma, marca: null };
  const e = await comTenant(tenant.id, () =>
    um<{ nome: string; logoUrl: string | null; cor: string; endereco: string }>(
      `select nome, logo_url as "logoUrl", cor_primaria as cor, endereco from estabelecimento limit 1`,
    ),
  );
  if (!e) return { plataforma, marca: null };
  return { plataforma, marca: { slug: tenant.slug, tipo: tenant.tipo, ...e } };
});
