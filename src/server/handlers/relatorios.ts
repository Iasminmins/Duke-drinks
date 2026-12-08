import "server-only";
import { FORMAS } from "@/lib/labels";
import { round2 } from "@/lib/utils";
import type { FormaPagamento, ResumoDashboard } from "@/types";
import { query, um } from "../db";
import { exigir, type Ctx } from "../comum";

const TZ = "America/Sao_Paulo";

/** Indicadores financeiros por período no fuso do estabelecimento. */
export async function getResumoDashboard(ctx: Ctx, de?: string, ate?: string, agrupamento?: "semana" | "mes" | "ano"): Promise<ResumoDashboard> {
  exigir(ctx, "admin");
  const data = (v?: string) => v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
  const inicio = data(de) ?? new Date().toLocaleDateString("sv-SE", { timeZone: TZ });
  const fim = data(ate) ?? inicio;
  const bucket = agrupamento === "ano" ? "ano" : "dia";

  const pagamentos = await query<{ forma: FormaPagamento; valor: number; criadoEm: string }>(
    `select forma, valor, criado_em as "criadoEm" from pagamentos where not estornado
       and (criado_em at time zone 'America/Sao_Paulo')::date between $1::date and $2::date
     union all select forma, valor, criado_em as "criadoEm" from pagamentos_venda_balcao
       where (criado_em at time zone 'America/Sao_Paulo')::date between $1::date and $2::date`,
    [inicio, fim],
  );
  const fechadas = await um<{ n: number }>(
    `select count(*)::int as n from comandas where status='fechada'
     and (fechada_em at time zone 'America/Sao_Paulo')::date between $1::date and $2::date`, [inicio, fim],
  );
  const vendasBalcao = await query<{ total: number }>(
    `select total from vendas_balcao where status='concluida'
     and (criado_em at time zone 'America/Sao_Paulo')::date between $1::date and $2::date`, [inicio, fim]);

  const vendidos = await query<{ nome: string; quantidade: number; total: number }>(
    `select nome, sum(quantidade) as quantidade, sum(total) as total from (
       select i.produto_id as chave, i.nome, i.quantidade::numeric as quantidade, i.preco_unitario * i.quantidade as total
         from itens_pedido i join pedidos p on p.id=i.pedido_id join comandas c on c.id=p.comanda_id
         where c.status='fechada' and (c.fechada_em at time zone 'America/Sao_Paulo')::date between $1::date and $2::date and i.status <> 'cancelado'
       union all
       select i.produto_id as chave, i.nome, i.quantidade, i.total from itens_venda_balcao i join vendas_balcao v on v.id=i.venda_id
         where (v.criado_em at time zone 'America/Sao_Paulo')::date between $1::date and $2::date and v.status='concluida'
     ) itens group by chave,nome order by sum(quantidade) desc limit 12`,
    [inicio, fim],
  );

  const itensPorPeriodoCategoria = await query<{ periodo: string; categoria: string; quantidade: number }>(
    `select periodo, categoria, sum(quantidade)::numeric as quantidade from (
       select case when $3='ano' then to_char((c.fechada_em at time zone 'America/Sao_Paulo'), 'MM/YYYY')
                   else to_char((c.fechada_em at time zone 'America/Sao_Paulo')::date, 'DD/MM') end as periodo,
              ca.nome as categoria, i.quantidade::numeric as quantidade, c.fechada_em as ocorrido_em
         from itens_pedido i join pedidos p on p.id=i.pedido_id join comandas c on c.id=p.comanda_id
         join produtos pr on pr.id=i.produto_id join categorias ca on ca.id=pr.categoria_id
         where c.status='fechada' and (c.fechada_em at time zone 'America/Sao_Paulo')::date between $1::date and $2::date and i.status <> 'cancelado'
       union all
       select case when $3='ano' then to_char((v.criado_em at time zone 'America/Sao_Paulo'), 'MM/YYYY')
                   else to_char((v.criado_em at time zone 'America/Sao_Paulo')::date, 'DD/MM') end as periodo,
              ca.nome as categoria, i.quantidade::numeric as quantidade, v.criado_em as ocorrido_em
         from itens_venda_balcao i join vendas_balcao v on v.id=i.venda_id
         join produtos pr on pr.id=i.produto_id join categorias ca on ca.id=pr.categoria_id
         where (v.criado_em at time zone 'America/Sao_Paulo')::date between $1::date and $2::date and v.status='concluida'
     ) itens group by periodo, categoria order by min(ocorrido_em), categoria`,
    [inicio, fim, bucket],
  );
  const abertas = await um<{ n: number }>(
    `select count(*)::int as n from comandas where status in ('aberta','aguardando_pagamento')`,
  );

  const buckets = await query<{ hora: string; total: number }>(
    `select case when $3='ano' then to_char(date_trunc('month', criado_em at time zone 'America/Sao_Paulo'),'MM/YYYY')
                 else to_char((criado_em at time zone 'America/Sao_Paulo')::date,'DD/MM') end as hora,
            sum(valor)::numeric(12,2) as total
     from (
       select criado_em,valor from pagamentos where not estornado
         and (criado_em at time zone 'America/Sao_Paulo')::date between $1::date and $2::date
       union all
       select criado_em,valor from pagamentos_venda_balcao
         where (criado_em at time zone 'America/Sao_Paulo')::date between $1::date and $2::date
     ) pagamentos group by 1 order by min(criado_em)`, [inicio, fim, bucket],
  );
  const pedidosDelivery = await um<{ quantidade: number; total: number }>(
    `select count(distinct c.id)::int as quantidade, coalesce(sum(pg.valor),0)::numeric(12,2) as total
     from comandas c left join pagamentos pg on pg.comanda_id=c.id and not pg.estornado
       and (pg.criado_em at time zone 'America/Sao_Paulo')::date between $1::date and $2::date
     where c.tipo_atendimento='delivery' and c.status <> 'cancelada'
       and (c.aberta_em at time zone 'America/Sao_Paulo')::date between $1::date and $2::date`, [inicio, fim],
  );
  const porHora = buckets.map((b) => ({ hora: b.hora, total: round2(b.total) }));
  const faturamento = round2(pagamentos.reduce((s, p) => s + p.valor, 0));
  const vendas = Number(fechadas?.n ?? 0) + vendasBalcao.length;

  return {
    faturamentoDia: faturamento,
    ticketMedio: vendas ? round2(faturamento / vendas) : 0,
    comandasFechadas: Number(fechadas?.n ?? 0),
    comandasAbertas: abertas?.n ?? 0,
    maisVendidos: vendidos.map((v) => ({ nome: v.nome, quantidade: v.quantidade, total: round2(v.total) })),
    itensPorPeriodoCategoria: itensPorPeriodoCategoria.map((v) => ({ periodo: v.periodo, categoria: v.categoria, quantidade: Number(v.quantidade) })),
    porHora,
    pedidosDelivery: pedidosDelivery?.quantidade ?? 0,
    faturamentoDelivery: round2(pedidosDelivery?.total ?? 0),
    porForma: FORMAS.map((forma) => ({
      forma,
      total: round2(pagamentos.filter((p) => p.forma === forma).reduce((s, p) => s + p.valor, 0)),
    })).filter((x) => x.total > 0),
  };
}
