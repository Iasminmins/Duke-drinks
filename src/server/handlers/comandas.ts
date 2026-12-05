import "server-only";
import { normalizarCelular } from "@/lib/celular";
import { round2 } from "@/lib/utils";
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

export async function listarComandas(ctx: Ctx, status: StatusComanda[]): Promise<ComandaDetalhada[]> {
  exigir(ctx, "caixa");
  const lista = (Array.isArray(status) ? status : []).filter((s) =>
    ["aberta", "aguardando_pagamento", "fechada", "cancelada"].includes(s),
  );
  const caixa = await um<{ abertoEm: string }>(`select aberto_em as "abertoEm" from caixas where fechado_em is null limit 1`);
  const cms = await query<Comanda>(
    `${COMANDA_SQL}
     where c.status = any($1)
       and (c.status not in ('fechada','cancelada') or c.arquivada_em is null)
       and (c.status in ('aberta','aguardando_pagamento') or (
         c.status = 'fechada' and $2::timestamptz is not null and c.fechada_em >= $2::timestamptz
       ))`,
    [lista, caixa?.abertoEm ?? null],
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
    const rateio = await um(
      `select 1 from divisoes_itens d join itens_pedido i on i.id=d.item_id join pedidos p on p.id=i.pedido_id where p.comanda_id=$1
       union all select 1 from divisoes_itens_participantes where comanda_id=$1 limit 1`,
      [cm.id], c,
    );
    if (rateio) throw new ServiceError("Desfaça a divisão do item antes de excluir permanentemente esta comanda", "CONFLITO");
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

/** Divide financeiramente o item de origem entre comandas abertas da mesma mesa. */
export async function dividirItemComanda(
  ctx: Ctx,
  pedidoId: string,
  itemId: string,
  comandaIdsEntrada: string[],
  valoresPersonalizados?: Array<{ comandaId: string; valor: number }>,
): Promise<void> {
  const sessao = exigir(ctx, "garcom", "caixa");
  const comandaIds = [...new Set((Array.isArray(comandaIdsEntrada) ? comandaIdsEntrada : []).map((id) => String(id).trim()).filter(Boolean))];
  if (comandaIds.length < 2) throw new ServiceError("Escolha ao menos duas comandas para dividir o item");
  if (comandaIds.length > 20) throw new ServiceError("É possível dividir um item entre até 20 comandas");

  await tx(async (c) => {
    const item = await um<{ id: string; comandaId: string; mesaId: string | null; status: string; preco: number; quantidade: number }>(
      `select i.id, p.comanda_id as "comandaId", cm.mesa_id as "mesaId", i.status,
              i.preco_unitario as preco, i.quantidade
       from itens_pedido i join pedidos p on p.id = i.pedido_id join comandas cm on cm.id = p.comanda_id
       where i.id = $1 and p.id = $2 for update of i, cm`,
      [String(itemId), String(pedidoId)],
      c,
    );
    if (!item) throw new ServiceError("Item não encontrado", "NAO_ENCONTRADO");
    if (item.status === "cancelado") throw new ServiceError("Item cancelado não pode ser dividido", "CONFLITO");
    if (!item.mesaId) throw new ServiceError("Só é possível dividir itens de comandas vinculadas a uma mesa", "CONFLITO");
    if (!comandaIds.includes(item.comandaId)) throw new ServiceError("A comanda onde o item foi lançado precisa participar da divisão");

    const source = await um<{ status: string }>(`select status from comandas where id=$1`, [item.comandaId], c);
    if (source?.status !== "aberta") throw new ServiceError("A comanda de origem precisa estar aberta para dividir o item", "CONFLITO");
    const existente = await um(`select id from divisoes_itens where item_id=$1`, [item.id], c);
    if (existente) throw new ServiceError("Este item já está dividido", "CONFLITO");

    const participantes = await query<{ id: string; status: string; mesaId: string | null }>(
      `select id, status, mesa_id as "mesaId" from comandas where id=any($1) order by id for update`,
      [comandaIds], c,
    );
    if (participantes.length !== comandaIds.length || participantes.some((cm) => cm.status !== "aberta" || cm.mesaId !== item.mesaId)) {
      throw new ServiceError("Selecione apenas comandas abertas da mesma mesa", "CONFLITO");
    }
    const pagamento = await um(`select 1 from pagamentos where comanda_id=any($1) and not estornado limit 1`, [comandaIds], c);
    if (pagamento) throw new ServiceError("Não é possível dividir item depois que uma das comandas já recebeu pagamento", "CONFLITO");

    const adicional = await um<{ total: number }>(`select coalesce(sum(preco),0)::numeric as total from item_adicionais where item_id=$1`, [item.id], c);
    const totalCentavos = Math.round(round2((item.preco + (adicional?.total ?? 0)) * item.quantidade) * 100);
    if (totalCentavos < comandaIds.length) throw new ServiceError("O valor do item é baixo demais para dividir entre tantas comandas");

    let valores: number[];
    if (valoresPersonalizados !== undefined) {
      const informados = new Map(valoresPersonalizados.map((v) => [String(v.comandaId), Math.round(Number(v.valor) * 100)]));
      if (informados.size !== comandaIds.length || comandaIds.some((id) => !informados.has(id))) throw new ServiceError("Informe um valor para cada comanda participante");
      valores = comandaIds.map((id) => informados.get(id)!);
      if (valores.some((v) => !Number.isSafeInteger(v) || v < 1) || valores.reduce((s, v) => s + v, 0) !== totalCentavos) {
        throw new ServiceError(`Os valores precisam somar ${round2(totalCentavos / 100).toFixed(2).replace(".", ",")}`);
      }
    } else {
      const base = Math.floor(totalCentavos / comandaIds.length);
      const centavosRestantes = totalCentavos % comandaIds.length;
      valores = comandaIds.map((_, i) => base + (i < centavosRestantes ? 1 : 0));
    }

    const divisao = await um<{ id: string }>(
      `insert into divisoes_itens (item_id, criado_por) values ($1,$2) returning id`,
      [item.id, sessao.uid], c,
    );
    for (const [parte, comandaParticipante] of comandaIds.entries()) {
      await c.query(
        `insert into divisoes_itens_participantes (divisao_id, comanda_id, valor, parte) values ($1,$2,$3,$4)`,
        [divisao!.id, comandaParticipante, valores[parte] / 100, parte + 1],
      );
    }
  });
}

/** Remove um rateio ainda sem pagamentos e restaura o item ao valor integral da comanda de origem. */
export async function removerDivisaoItemComanda(ctx: Ctx, itemId: string): Promise<void> {
  exigir(ctx, "garcom", "caixa");
  await tx(async (c) => {
    const divisao = await um<{ id: string }>(`select id from divisoes_itens where item_id=$1 for update`, [String(itemId)], c);
    if (!divisao) throw new ServiceError("A divisão não foi encontrada", "NAO_ENCONTRADO");
    const bloqueio = await um(
      `select 1 from divisoes_itens_participantes part
       join comandas cm on cm.id=part.comanda_id
       where part.divisao_id=$1 and cm.status not in ('aberta','aguardando_pagamento')
       union all
       select 1 from divisoes_itens_participantes part
       join pagamentos pg on pg.comanda_id=part.comanda_id and not pg.estornado
       where part.divisao_id=$1 limit 1`,
      [divisao.id], c,
    );
    if (bloqueio) throw new ServiceError("Não dá para desfazer: uma comanda participante já foi encerrada ou recebeu pagamento");
    await c.query(`delete from divisoes_itens where id=$1`, [divisao.id]);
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
    const rateio = await um(`select id from divisoes_itens_participantes where comanda_id=$1 limit 1`, [cm.id], c);
    if (rateio) throw new ServiceError("Desfaça as divisões de itens desta comanda antes de cancelá-la", "CONFLITO");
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
