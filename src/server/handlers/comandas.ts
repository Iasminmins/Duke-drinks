import "server-only";
import { normalizarCelular } from "@/lib/celular";
import { ServiceError } from "@/services/_base";
import type { FiltroHistorico } from "@/services/comandas.service";
import type { Comanda, ComandaDetalhada, StatusComanda } from "@/types";
import { pool, query, tx, um } from "../db";
import { bloqueado, limpar, registrarFalha } from "../limite";
import { COMANDA_SQL, codigoConfere, comandaPorId, detalhar, exigir, type Ctx } from "../comum";

const TZ = "America/Sao_Paulo";

/**
 * Acesso a uma comanda: equipe logada OU o cliente com o código dela (limitado contra tentativa e erro).
 * Devolve a comanda ou lança erro.
 */
async function autorizar(ctx: Ctx, id: string, codigo?: string): Promise<Comanda> {
  const cm = await comandaPorId(pool(), String(id));
  if (ctx.sessao && ctx.sessao.papel !== "cozinha" && ctx.sessao.papel !== "bar") {
    if (!cm) throw new ServiceError("Comanda não encontrada", "NAO_ENCONTRADO");
    return cm;
  }
  const chave = `cmd:${ctx.ip}:${id}`;
  if (bloqueado(chave, 10, 5 * 60_000)) {
    throw new ServiceError("Muitas tentativas. Tente de novo em alguns minutos.", "PROIBIDO");
  }
  if (!cm || !codigoConfere(cm, codigo)) {
    registrarFalha(chave);
    throw new ServiceError("QR inválido ou expirado. Peça ajuda ao garçom.", "PROIBIDO");
  }
  limpar(chave);
  return cm;
}

export async function getComanda(ctx: Ctx, id: string, codigo?: string): Promise<ComandaDetalhada> {
  const cm = await autorizar(ctx, id, codigo);
  return (await detalhar(pool(), [cm]))[0];
}

export async function listarComandas(ctx: Ctx, status: StatusComanda[], diaFechadas?: string): Promise<ComandaDetalhada[]> {
  exigir(ctx, "caixa");
  const lista = (Array.isArray(status) ? status : []).filter((s) =>
    ["aberta", "aguardando_pagamento", "fechada", "cancelada"].includes(s),
  );
  const dia = diaFechadas && /^\d{4}-\d{2}-\d{2}$/.test(diaFechadas) ? diaFechadas : null;
  const cms = await query<Comanda>(
    `${COMANDA_SQL}
     where c.status = any($1)
       and (c.status not in ('fechada','cancelada') or c.arquivada_em is null)
       and (c.status in ('aberta','aguardando_pagamento') or (
         c.status in ('fechada','cancelada') and (
           ($2::date is null and c.fechada_em >= now() - interval '24 hours') or
           ($2::date is not null and (c.fechada_em at time zone '${TZ}')::date = $2::date)
         )
       ))`,
    [lista, dia],
  );
  const det = await detalhar(pool(), cms);
  return det.sort((a, b) => {
    if (a.status !== b.status) return a.status === "aguardando_pagamento" ? -1 : 1;
    return a.numero - b.numero;
  });
}

export async function historicoComandas(ctx: Ctx, f: FiltroHistorico): Promise<ComandaDetalhada[]> {
  exigir(ctx, "caixa");
  const data = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const busca = String(f?.busca ?? "").trim().slice(0, 80) || null;
  const cms = await query<Comanda>(
    `${COMANDA_SQL}
     where c.status in ('fechada','cancelada')
       and (($5::boolean and c.arquivada_em is not null) or (not $5::boolean and c.arquivada_em is null))
       and ($1::date is null or (coalesce(c.fechada_em, c.aberta_em) at time zone '${TZ}')::date >= $1::date)
       and ($2::date is null or (coalesce(c.fechada_em, c.aberta_em) at time zone '${TZ}')::date <= $2::date)
       and ($3::text is null or exists (select 1 from pagamentos p where p.comanda_id = c.id and p.forma = $3 and not p.estornado))
       and ($4::text is null or c.fechada_por = $4)
       and ($6::text is null or c.numero::text ilike '%' || $6 || '%' or coalesce(c.cliente_nome, '') ilike '%' || $6 || '%' or c.observacao_fechamento ilike '%' || $6 || '%')
     order by c.fechada_em desc nulls last
     limit 500`,
    [data(f?.de), data(f?.ate), f?.forma || null, f?.operadorId || null, f?.arquivadas === true, busca],
  );
  const det = await detalhar(pool(), cms);
  return det.sort((a, b) => (b.fechadaEm ?? "").localeCompare(a.fechadaEm ?? ""));
}

/** Edita somente a identificação e a observação de um registro já encerrado. */
export async function editarDadosHistoricoComanda(ctx: Ctx, comandaId: string, nome: string, celular: string, observacao: string): Promise<void> {
  const sessao = exigir(ctx, "caixa");
  const n = String(nome ?? "").trim();
  if (n && n.length < 2) throw new ServiceError("O nome deve ter ao menos 2 caracteres");
  if (n.length > 100) throw new ServiceError("O nome deve ter no máximo 100 caracteres");
  const bruto = String(celular ?? "").trim();
  const cel = bruto ? normalizarCelular(bruto) : null;
  if (bruto && !cel) throw new ServiceError("Celular inválido. Use DDD + número");
  const obs = String(observacao ?? "").trim();
  if (obs.length > 500) throw new ServiceError("A observação deve ter no máximo 500 caracteres");
  const r = await um(
    `update comandas set cliente_nome=$2, cliente_celular=$3, observacao_fechamento=$4,
       dados_historico_editados_em=now(), dados_historico_editados_por=$5
     where id=$1 and status in ('fechada','cancelada') returning id`,
    [comandaId, n || null, cel, obs, sessao.uid],
  );
  if (!r) throw new ServiceError("Só é possível editar comandas encerradas", "CONFLITO");
}

async function arquivarOuRestaurarHistorico(ctx: Ctx, comandaId: string, restaurar: boolean): Promise<void> {
  const sessao = exigir(ctx, "caixa");
  await tx(async (c) => {
    const cm = await um<{ status: string; arquivadaEm: string | null }>(
      `select status, arquivada_em as "arquivadaEm" from comandas where id=$1 for update`, [comandaId], c,
    );
    if (!cm) throw new ServiceError("Comanda não encontrada", "NAO_ENCONTRADO");
    if (!["fechada", "cancelada"].includes(cm.status)) throw new ServiceError("Só é possível arquivar comandas encerradas", "CONFLITO");
    if (restaurar && !cm.arquivadaEm) throw new ServiceError("Esta comanda não está arquivada", "CONFLITO");
    if (!restaurar && cm.arquivadaEm) throw new ServiceError("Esta comanda já está arquivada", "CONFLITO");
    await c.query(restaurar
      ? `update comandas set arquivada_em=null, arquivada_por=null where id=$1`
      : `update comandas set arquivada_em=now(), arquivada_por=$2 where id=$1`,
    restaurar ? [comandaId] : [comandaId, sessao.uid]);
  });
}

export function arquivarComandaHistorico(ctx: Ctx, comandaId: string): Promise<void> {
  return arquivarOuRestaurarHistorico(ctx, comandaId, false);
}

export function restaurarComandaHistorico(ctx: Ctx, comandaId: string): Promise<void> {
  return arquivarOuRestaurarHistorico(ctx, comandaId, true);
}

/** Apaga permanentemente uma comanda encerrada e os seus pedidos e pagamentos vinculados. */
export async function excluirComandaHistoricoPermanentemente(ctx: Ctx, comandaId: string): Promise<void> {
  exigir(ctx, "admin");
  await tx(async (c) => {
    const cm = await um<{ id: string; status: string }>(`select id, status from comandas where id=$1 for update`, [String(comandaId)], c);
    if (!cm) throw new ServiceError("Comanda não encontrada", "NAO_ENCONTRADO");
    if (!["fechada", "cancelada"].includes(cm.status)) throw new ServiceError("Só é possível excluir permanentemente comandas encerradas", "CONFLITO");
    await c.query(`delete from pagamentos where comanda_id=$1`, [cm.id]);
    await c.query(`delete from pedidos where comanda_id=$1`, [cm.id]);
    await c.query(`delete from comandas where id=$1`, [cm.id]);
  });
}

/** Fecha uma comanda cujo total foi coberto integralmente por desconto, sem inventar pagamento de R$ 0,00. */
export async function fecharComandaComDescontoTotal(ctx: Ctx, comandaId: string, observacao: string): Promise<void> {
  const sessao = exigir(ctx, "caixa", "garcom");
  const obs = String(observacao ?? "").trim();
  if (obs.length > 500) throw new ServiceError("A observação deve ter no máximo 500 caracteres");
  await tx(async (c) => {
    if (sessao.papel === "garcom") {
      const config = await um<{ permitido: boolean }>(`select garcom_pode_receber_pagamento as permitido from estabelecimento limit 1`, [], c);
      if (!config?.permitido) throw new ServiceError("A cobrança na mesa não está liberada para garçons neste estabelecimento", "PROIBIDO");
    }
    const caixa = await um<{ id: string }>(`select id from caixas where fechado_em is null limit 1 for update`, [], c);
    if (!caixa) throw new ServiceError("Abra o caixa antes de fechar a comanda", "PROIBIDO");
    const cm = await um<Comanda>(`${COMANDA_SQL} where c.id=$1 for update of c`, [String(comandaId)], c);
    if (!cm) throw new ServiceError("Comanda não encontrada", "NAO_ENCONTRADO");
    if (cm.status === "fechada") return;
    if (cm.status === "cancelada") throw new ServiceError("Comanda cancelada não pode ser fechada novamente", "CONFLITO");
    const { totais } = (await detalhar(c, [cm]))[0];
    if (cm.desconto <= 0 || totais.total > 0.001 || totais.pago > 0.001) {
      throw new ServiceError("Use esta opção somente quando o desconto cobrir o total e não houver pagamento pendente");
    }
    await c.query(
      `update comandas set status='fechada', fechada_em=now(), fechada_por=$2, chamando_garcom=false,
         observacao_fechamento=case when $3='' then observacao_fechamento else $3 end where id=$1`,
      [cm.id, sessao.uid, obs],
    );
  });
}

export async function chamarGarcom(ctx: Ctx, comandaId: string, codigo?: string): Promise<void> {
  const cm = await autorizar(ctx, comandaId, codigo);
  if (cm.status !== "aberta") throw new ServiceError("Comanda não está aberta", "PROIBIDO");
  await query(`update comandas set chamando_garcom = true, chamado_em = now() where id = $1`, [cm.id]);
}

export async function atenderChamado(ctx: Ctx, comandaId: string): Promise<void> {
  exigir(ctx, "garcom");
  await query(`update comandas set chamando_garcom = false, chamado_em = null where id = $1`, [comandaId]);
}

export async function pedirConta(ctx: Ctx, comandaId: string, codigo?: string): Promise<void> {
  const cm = await autorizar(ctx, comandaId, codigo);
  if (cm.status !== "aberta") throw new ServiceError("A conta já foi solicitada", "CONFLITO");
  await query(
    `update comandas set status = 'aguardando_pagamento', chamando_garcom = false where id = $1 and status = 'aberta'`,
    [cm.id],
  );
}

/** devolve a comanda para "aberta" (cliente quer pedir mais depois de pedir a conta) */
export async function reabrirComanda(ctx: Ctx, comandaId: string): Promise<void> {
  exigir(ctx, "garcom", "caixa");
  const r = await um(
    `update comandas set status = 'aberta' where id = $1 and status = 'aguardando_pagamento' returning id`,
    [comandaId],
  );
  if (!r) throw new ServiceError("Não é possível reabrir", "CONFLITO");
}

export async function ajustarComanda(
  ctx: Ctx,
  comandaId: string,
  ajustes: { cobrarTaxaServico?: boolean; desconto?: number },
): Promise<void> {
  exigir(ctx, "garcom", "caixa");
  const cm = await comandaPorId(pool(), String(comandaId));
  if (!cm) throw new ServiceError("Comanda não encontrada", "NAO_ENCONTRADO");
  if (cm.status === "fechada" || cm.status === "cancelada") {
    throw new ServiceError("Comanda fechada não pode ser alterada", "PROIBIDO");
  }
  if (ajustes?.desconto !== undefined && !(Number(ajustes.desconto) >= 0)) throw new ServiceError("Desconto inválido");
  await query(
    `update comandas set
       cobrar_taxa_servico = coalesce($2::boolean, cobrar_taxa_servico),
       desconto = coalesce($3::numeric, desconto)
     where id = $1`,
    [
      comandaId,
      ajustes?.cobrarTaxaServico === undefined ? null : !!ajustes.cobrarTaxaServico,
      ajustes?.desconto === undefined ? null : Number(ajustes.desconto),
    ],
  );
}

export async function cancelarComanda(ctx: Ctx, comandaId: string, _usuarioId?: string): Promise<void> {
  const sessao = exigir(ctx, "garcom", "caixa");
  await tx(async (c) => {
    const cm = await um<{ id: string }>(`select id from comandas where id = $1 for update`, [comandaId], c);
    if (!cm) throw new ServiceError("Comanda não encontrada", "NAO_ENCONTRADO");
    const pg = await um<{ n: number }>(
      `select count(*)::int as n from pagamentos where comanda_id = $1 and not estornado`,
      [comandaId],
      c,
    );
    if (pg && pg.n > 0) throw new ServiceError("Estorne os pagamentos antes de cancelar", "CONFLITO");
    await c.query(
      `update comandas set status = 'cancelada', fechada_em = now(), fechada_por = $2, chamando_garcom = false where id = $1`,
      [comandaId, sessao.uid],
    );
  });
}

async function validarDados(nome: unknown, celular: unknown) {
  const n = String(nome ?? "").trim();
  if (n.length < 2) throw new ServiceError("Informe seu nome");
  const cel = normalizarCelular(String(celular ?? ""));
  const bruto = String(celular ?? "").trim();
  const config = await um<{ obrigatorio: boolean }>(`select celular_obrigatorio_comanda as obrigatorio from estabelecimento limit 1`);
  if (bruto && !cel) throw new ServiceError("Celular inválido. Use DDD + número, ex.: (24) 99999-8888");
  if ((config?.obrigatorio ?? true) && !cel) throw new ServiceError("Informe o celular com DDD, ex.: (24) 99999-8888");
  return { nome: n, celular: cel };
}

/** garçom/caixa corrige ou completa nome e celular da comanda */
export async function atualizarCliente(ctx: Ctx, comandaId: string, nome: string, celular: string): Promise<void> {
  exigir(ctx, "garcom", "caixa");
  const v = await validarDados(nome, celular);
  const r = await um(
    `update comandas set cliente_nome = $2, cliente_celular = $3 where id = $1 returning id`,
    [comandaId, v.nome, v.celular],
  );
  if (!r) throw new ServiceError("Comanda não encontrada", "NAO_ENCONTRADO");
}

/** cliente informa nome e celular no QR (exige o código da comanda) */
export async function identificarCliente(
  ctx: Ctx,
  comandaId: string,
  codigo: string,
  nome: string,
  celular: string,
): Promise<void> {
  const cm = await autorizar({ ...ctx, sessao: null }, comandaId, codigo);
  if (cm.status !== "aberta") throw new ServiceError("Comanda não está aberta", "PROIBIDO");
  const v = await validarDados(nome, celular);
  await query(`update comandas set cliente_nome = $2, cliente_celular = $3 where id = $1`, [cm.id, v.nome, v.celular]);
}
