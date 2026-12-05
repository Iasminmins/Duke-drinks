import "server-only";
import { PROXIMO_STATUS } from "@/lib/labels";
import { normalizarCelular } from "@/lib/celular";
import { pedidoPodeSerCriado } from "@/lib/operacao-segura";
import { ServiceError } from "@/services/_base";
import type { NovoPedido } from "@/services/pedidos.service";
import type { Comanda, ItemPedido, Notificacao, Pedido, StatusPedido, TicketKds } from "@/types";
import { pool, query, tx, um } from "../db";
import { bloqueado, limpar, registrarFalha } from "../limite";
import { carregarPedidos, codigoConfere, comandaPorId, detalhar, exigir, COMANDA_SQL, type Ctx } from "../comum";

const ORDEM: StatusPedido[] = ["recebido", "preparando", "pronto", "entregue", "cancelado"];
const menorStatus = (itens: Pick<ItemPedido, "status">[]) =>
  itens.reduce<StatusPedido>((min, i) => (ORDEM.indexOf(i.status) < ORDEM.indexOf(min) ? i.status : min), "entregue");

async function exigirDeliveryAtivo() {
  const r = await um<{ modulos: { delivery?: boolean } | null }>(`select modulos from estabelecimento limit 1`);
  if (r?.modulos?.delivery !== true) throw new ServiceError("Ative o módulo de Delivery nas configurações", "PROIBIDO");
}

export interface NovoDelivery {
  clienteNome: string;
  clienteCelular: string;
  enderecoEntrega: string;
  observacao?: string;
  formaPagamento: "dinheiro" | "pix" | "credito" | "debito";
  itens: NonNullable<NovoPedido["itens"]>;
}

export async function listarClientesDelivery(ctx: Ctx) {
  exigir(ctx, "admin", "caixa", "garcom");
  await exigirDeliveryAtivo();
  return query<{ id: string; nome: string; celular: string; endereco: string; observacao: string; atualizadoEm: string }>(
    `select id,nome,celular,endereco,observacao,atualizado_em as "atualizadoEm" from clientes_delivery order by nome`,
  );
}

export async function salvarClienteDelivery(ctx: Ctx, dados: { id?: string; nome: string; celular: string; endereco: string; observacao?: string }) {
  exigir(ctx, "admin", "caixa", "garcom");
  await exigirDeliveryAtivo();
  const nome = String(dados?.nome ?? "").trim();
  const celular = normalizarCelular(String(dados?.celular ?? ""));
  const endereco = String(dados?.endereco ?? "").trim().slice(0, 500);
  const observacao = String(dados?.observacao ?? "").trim().slice(0, 300);
  if (nome.length < 2 || !celular || endereco.length < 5) throw new ServiceError("Informe nome, celular válido e endereço completo");
  const id = String(dados?.id ?? "");
  const r = await um<{ id: string; nome: string; celular: string; endereco: string; observacao: string; atualizadoEm: string }>(
    id
      ? `update clientes_delivery set nome=$2,celular=$3,endereco=$4,observacao=$5,atualizado_em=now() where id=$1
         returning id,nome,celular,endereco,observacao,atualizado_em as "atualizadoEm"`
      : `insert into clientes_delivery (nome,celular,endereco,observacao) values ($1,$2,$3,$4)
         on conflict (estabelecimento_id,celular) do update set nome=excluded.nome,endereco=excluded.endereco,observacao=excluded.observacao,atualizado_em=now()
         returning id,nome,celular,endereco,observacao,atualizado_em as "atualizadoEm"`,
    id ? [id,nome,celular,endereco,observacao] : [nome,celular,endereco,observacao],
  );
  if (!r) throw new ServiceError("Não foi possível salvar o cliente", "CONFLITO");
  return r;
}

export async function criarPedidoDelivery(ctx: Ctx, dados: NovoDelivery): Promise<{ id: string; numero: number }> {
  const sessao = exigir(ctx, "garcom", "caixa");
  await exigirDeliveryAtivo();
  const nome = String(dados?.clienteNome ?? "").trim();
  const celular = normalizarCelular(String(dados?.clienteCelular ?? ""));
  const endereco = String(dados?.enderecoEntrega ?? "").trim().slice(0, 500);
  const obs = String(dados?.observacao ?? "").trim().slice(0, 300) || null;
  if (nome.length < 2) throw new ServiceError("Informe o nome do cliente");
  if (!celular) throw new ServiceError("Informe um celular com DDD válido");
  if (endereco.length < 5) throw new ServiceError("Informe o endereço de entrega completo");
  const formaPagamento = dados?.formaPagamento;
  if (formaPagamento !== "dinheiro" && formaPagamento !== "pix" && formaPagamento !== "credito" && formaPagamento !== "debito") throw new ServiceError("Escolha uma forma de pagamento válida");
  const itensEntrada = Array.isArray(dados?.itens) ? dados.itens : [];
  if (!itensEntrada.length || itensEntrada.length > 60) throw new ServiceError("Adicione de 1 a 60 itens ao pedido");

  return tx(async (c) => {
    const caixa = formaPagamento === "pix"
      ? await um<{ id: string }>(`select id from caixas where fechado_em is null limit 1 for update`, [], c)
      : null;
    if (formaPagamento === "pix" && !caixa) throw new ServiceError("Abra o caixa antes de registrar o recebimento do Pix", "PROIBIDO");
    await c.query(
      `insert into clientes_delivery (nome,celular,endereco) values ($1,$2,$3)
       on conflict (estabelecimento_id,celular) do update set nome=excluded.nome,endereco=excluded.endereco,atualizado_em=now()`, [nome,celular,endereco],
    );
    const cartoes = await um<{ existe: boolean }>(`select exists(select 1 from cartoes where ativo) as existe`, [], c);
    const proximo = await um<{ numero: number }>(
      cartoes?.existe
        ? `select k.numero from cartoes k where k.ativo and not exists
           (select 1 from comandas cm where cm.numero=k.numero and cm.status in ('aberta','aguardando_pagamento'))
           order by k.numero limit 1`
        : `select n as numero from generate_series(1,9999) n where not exists
           (select 1 from comandas cm where cm.numero=n and cm.status in ('aberta','aguardando_pagamento'))
           order by n limit 1`,
      [], c,
    );
    if (!proximo) throw new ServiceError("Não há comandas livres para abrir o delivery", "CONFLITO");
    const cmd = await um<{ id: string }>(
      `insert into comandas (numero, token, aberta_por, cliente_nome, cliente_celular, tipo_atendimento, endereco_entrega, cobrar_taxa_servico, forma_pagamento_delivery)
       values ($1, encode(gen_random_bytes(12),'hex'), $2, $3, $4, 'delivery', $5, false, $6) returning id`,
      [proximo.numero, sessao.uid, nome, celular, endereco, formaPagamento], c,
    );
    if (!cmd) throw new ServiceError("Não foi possível abrir o pedido delivery", "CONFLITO");

    const ids = [...new Set(itensEntrada.map((i) => String(i.produtoId)))];
    const produtos = await query<{ id: string; nome: string; preco: number; precoDelivery: number | null; setorId: string; esgotado: boolean; ativo: boolean; unidade: string; controlaEstoque: boolean; estoque: number }>(
      `select id, nome, preco, preco_delivery as "precoDelivery", setor_id as "setorId", esgotado, ativo, unidade, controla_estoque as "controlaEstoque", estoque from produtos where id=any($1) order by id for update`, [ids], c,
    );
    const adicionais = await query<{ produtoId: string; adicionalId: string; nome: string; preco: number }>(
      `select pa.produto_id as "produtoId", a.id as "adicionalId", a.nome, a.preco
       from produto_adicionais pa join adicionais a on a.id=pa.adicional_id where pa.produto_id=any($1)`, [ids], c,
    );
    const pedido = await um<{ id: string }>(`insert into pedidos (comanda_id, origem) values ($1,'delivery') returning id`, [cmd.id], c);
    for (const it of itensEntrada) {
      const produto = produtos.find((p) => p.id === String(it.produtoId) && p.ativo);
      if (!produto) throw new ServiceError("Um produto não está mais disponível", "NAO_ENCONTRADO");
      if (produto.esgotado) throw new ServiceError(`${produto.nome} está esgotado`, "CONFLITO");
      const quantidade = Number(it.quantidade);
      const porPeso = produto.unidade.trim().toLowerCase() === "kg";
      if (!Number.isFinite(quantidade) || quantidade <= 0 || quantidade > 50 || (porPeso ? Math.round(quantidade * 1000) !== quantidade * 1000 : !Number.isInteger(quantidade))) throw new ServiceError("Quantidade inválida");
      const estoqueBaixado = produto.controlaEstoque;
      if (estoqueBaixado) {
        const baixado = await um<{ estoque: number }>(`update produtos set estoque=estoque-$2 where id=$1 and estoque >= $2 returning estoque`, [produto.id, quantidade], c);
        if (!baixado) throw new ServiceError(`Estoque insuficiente para ${produto.nome}. Saldo atualizado indisponível.`);
        await c.query(
          `insert into movimentos_estoque (produto_id, usuario_id, tipo, motivo, quantidade, observacao) values ($1,$2,'saida','venda_comanda',$3,$4)`,
          [produto.id, ctx.sessao?.uid ?? null, quantidade, "Venda pela comanda"],
        );
      }
      const precoUnitario = produto.precoDelivery ?? produto.preco;
      const item = await um<{ id: string }>(
        `insert into itens_pedido (pedido_id,produto_id,nome,preco_unitario,quantidade,observacao,setor_id,estoque_baixado)
         values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
        [pedido!.id, produto.id, produto.nome, precoUnitario, quantidade, [obs, String(it.observacao ?? "").trim()].filter(Boolean).join(" · ").slice(0,140) || null, produto.setorId, estoqueBaixado], c,
      );
      for (const adicionalId of Array.isArray(it.adicionaisIds) ? it.adicionaisIds.map(String) : []) {
        const adicional = adicionais.find((a) => a.produtoId === produto.id && a.adicionalId === adicionalId);
        if (adicional) await c.query(
          `insert into item_adicionais (item_id,adicional_id,nome,preco) values ($1,$2,$3,$4)`,
          [item!.id, adicional.adicionalId, adicional.nome, adicional.preco],
        );
      }
    }
    if (formaPagamento === "pix") {
      const comanda = await um<Comanda>(`${COMANDA_SQL} where c.id=$1`, [cmd.id], c);
      const detalhe = comanda && (await detalhar(c, [comanda]))[0];
      if (!detalhe || detalhe.totais.total <= 0) throw new ServiceError("O total do pedido precisa ser maior que zero para receber Pix");
      await c.query(
        `insert into pagamentos (comanda_id,caixa_id,forma,valor,usuario_id) values ($1,$2,'pix',$3,$4)`,
        [cmd.id, caixa!.id, detalhe.totais.total, sessao.uid],
      );
      await c.query(`update comandas set status='fechada',fechada_em=now(),fechada_por=$2 where id=$1`, [cmd.id, sessao.uid]);
    }
    return { id: cmd.id, numero: proximo.numero };
  });
}

export async function listarDelivery(ctx: Ctx): Promise<Array<{ id: string; numero: number; status: string; statusEntrega: string; abertaEm: string; clienteNome?: string; clienteCelular?: string; enderecoEntrega: string; formaPagamento?: string; total: number; pedidos: Pedido[] }>> {
  exigir(ctx, "admin", "caixa", "garcom");
  await exigirDeliveryAtivo();
  const comandas = await query<Comanda>(
    `${COMANDA_SQL} where c.tipo_atendimento='delivery'
       and (c.status in ('aberta','aguardando_pagamento') or c.aberta_em >= now() - interval '7 days')
     order by case c.status_entrega when 'recebido' then 0 when 'preparando' then 1 when 'pronto' then 2 when 'saiu' then 3 else 4 end, c.aberta_em desc limit 300`,
  );
  const detalhes = await detalhar(pool(), comandas);
  return detalhes.map((cm) => ({
    id: cm.id, numero: cm.numero, status: cm.status, statusEntrega: cm.statusEntrega ?? "recebido", abertaEm: cm.abertaEm,
    clienteNome: cm.clienteNome, clienteCelular: cm.clienteCelular, enderecoEntrega: cm.enderecoEntrega ?? "",
    formaPagamento: cm.formaPagamentoDelivery,
    total: cm.totais.total, pedidos: cm.pedidos.filter((p) => p.origem === "delivery"),
  }));
}

export async function avancarEntrega(ctx: Ctx, comandaId: string): Promise<string> {
  exigir(ctx, "admin", "caixa", "garcom");
  await exigirDeliveryAtivo();
  const ordem = ["recebido", "preparando", "pronto", "saiu", "entregue"];
  return tx(async (c) => {
    const atual = await um<{ statusEntrega: string; tipo: string }>(
      `select status_entrega as "statusEntrega", tipo_atendimento as tipo from comandas where id=$1 for update`, [comandaId], c,
    );
    if (!atual || atual.tipo !== "delivery") throw new ServiceError("Pedido delivery não encontrado", "NAO_ENCONTRADO");
    const prox = ordem[ordem.indexOf(atual.statusEntrega) + 1];
    if (!prox) throw new ServiceError("A entrega já foi concluída", "CONFLITO");
    await c.query(`update comandas set status_entrega=$2 where id=$1`, [comandaId, prox]);
    return prox;
  });
}

export async function maisVendidosDelivery(ctx: Ctx, de?: string, ate?: string): Promise<Array<{ nome: string; unidade: string; quantidade: number; total: number }>> {
  exigir(ctx, "admin", "caixa");
  await exigirDeliveryAtivo();
  const data = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  return query<{ nome: string; unidade: string; quantidade: number; total: number }>(
    `select i.nome, pr.unidade, sum(i.quantidade)::numeric(12,3) as quantidade,
            sum(i.quantidade*i.preco_unitario + coalesce(ad.total,0)*i.quantidade)::numeric(12,2) as total
     from itens_pedido i join pedidos p on p.id=i.pedido_id join comandas c on c.id=p.comanda_id
     join produtos pr on pr.id=i.produto_id
     left join lateral (select sum(ia.preco) as total from item_adicionais ia where ia.item_id=i.id) ad on true
     where p.origem='delivery' and c.status='fechada' and i.status <> 'cancelado'
       and exists (select 1 from pagamentos pg where pg.comanda_id=c.id and not pg.estornado)
       and ($1::date is null or (p.criado_em at time zone 'America/Sao_Paulo')::date >= $1::date)
       and ($2::date is null or (p.criado_em at time zone 'America/Sao_Paulo')::date <= $2::date)
     group by i.produto_id,i.nome,pr.unidade order by quantidade desc,total desc limit 10`, [data(de), data(ate)],
  );
}

export async function criarPedido(ctx: Ctx, dados: NovoPedido): Promise<Pedido> {
  const origem = dados?.origem === "garcom" ? "garcom" : "cliente";
  if (origem === "garcom") {
    exigir(ctx, "garcom", "caixa");
    if (dados.canal === "delivery") await exigirDeliveryAtivo();
  }

  const cm = await comandaPorId(pool(), String(dados?.comandaId));
  if (origem === "cliente") {
    const chave = `cmd:${ctx.ip}:${dados?.comandaId}`;
    if (bloqueado(chave, 10, 5 * 60_000)) {
      throw new ServiceError("Muitas tentativas. Tente de novo em alguns minutos.", "PROIBIDO");
    }
    if (!cm || !codigoConfere(cm as Comanda, dados?.codigo)) {
      registrarFalha(chave);
      throw new ServiceError("QR da comanda inválido. Peça ajuda ao garçom.", "PROIBIDO");
    }
    limpar(chave);
  }
  if (!cm || cm.status !== "aberta") {
    throw new ServiceError("Esta comanda não está aberta para pedidos", "PROIBIDO");
  }
  const itensEntrada = Array.isArray(dados.itens) ? dados.itens : [];
  if (!itensEntrada.length) throw new ServiceError("O pedido está vazio");
  if (itensEntrada.length > 60) throw new ServiceError("Pedido grande demais. Envie em partes.");

  return tx(async (c) => {
    // Pagamentos e cancelamentos também bloqueiam a linha da comanda. A validação
    // precisa ser refeita aqui para um pedido não entrar depois do fechamento.
    const cmBloqueada = await um<Comanda>(`${COMANDA_SQL} where c.id = $1 for update of c`, [cm.id], c);
    if (!cmBloqueada || !pedidoPodeSerCriado({
      status: cmBloqueada.status,
      origem,
      codigoValido: origem === "garcom" || codigoConfere(cmBloqueada, dados?.codigo),
    })) {
      throw new ServiceError("Esta comanda não está aberta para pedidos", "PROIBIDO");
    }
    const ids = [...new Set(itensEntrada.map((i) => String(i.produtoId)))];
    const prods = await query<{ id: string; nome: string; preco: number; precoDelivery: number | null; setorId: string; esgotado: boolean; ativo: boolean; unidade: string; controlaEstoque: boolean; estoque: number }>(
      `select id, nome, preco, preco_delivery as "precoDelivery", setor_id as "setorId", esgotado, ativo, unidade, controla_estoque as "controlaEstoque", estoque from produtos where id = any($1) order by id for update`,
      [ids],
      c,
    );
    const permitidos = await query<{ produtoId: string; adicionalId: string; nome: string; preco: number }>(
      `select pa.produto_id as "produtoId", a.id as "adicionalId", a.nome, a.preco
       from produto_adicionais pa join adicionais a on a.id = pa.adicional_id where pa.produto_id = any($1)`,
      [ids],
      c,
    );

    const ped = await um<{ id: string }>(
      `insert into pedidos (comanda_id, origem) values ($1, $2) returning id`,
      [cm.id, origem],
      c,
    );

    for (const it of itensEntrada) {
      const prod = prods.find((p) => p.id === String(it.produtoId) && p.ativo);
      if (!prod) throw new ServiceError("Um dos produtos não está mais disponível", "NAO_ENCONTRADO");
      if (prod.esgotado) throw new ServiceError(`${prod.nome} acabou de esgotar`, "CONFLITO");
      const qtd = Number(it.quantidade);
      const porPeso = prod.unidade.trim().toLowerCase() === "kg";
      if (!Number.isFinite(qtd) || qtd <= 0 || qtd > 50 || (porPeso ? Math.round(qtd * 1000) !== qtd * 1000 : !Number.isInteger(qtd))) throw new ServiceError("Quantidade inválida");
      const estoqueBaixado = prod.controlaEstoque;
      if (estoqueBaixado) {
        const baixado = await um<{ estoque: number }>(`update produtos set estoque=estoque-$2 where id=$1 and estoque >= $2 returning estoque`, [prod.id, qtd], c);
        if (!baixado) throw new ServiceError(`Estoque insuficiente para ${prod.nome}. Saldo atualizado indisponível.`);
        await c.query(
          `insert into movimentos_estoque (produto_id, usuario_id, tipo, motivo, quantidade, observacao) values ($1,$2,'saida','venda_comanda',$3,$4)`,
          [prod.id, ctx.sessao?.uid ?? null, qtd, `Venda pela comanda #${cm.numero}`],
        );
      }
      const obs = String(it.observacao ?? "").trim().slice(0, 140) || null;
      const precoUnitario = origem === "garcom" && dados.canal === "delivery" ? prod.precoDelivery ?? prod.preco : prod.preco;
      const item = await um<{ id: string }>(
        `insert into itens_pedido (pedido_id, produto_id, nome, preco_unitario, quantidade, observacao, setor_id, estoque_baixado)
         values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
        [ped!.id, prod.id, prod.nome, precoUnitario, qtd, obs, prod.setorId, estoqueBaixado],
        c,
      );
      const pedidos = Array.isArray(it.adicionaisIds) ? it.adicionaisIds.map(String) : [];
      for (const aid of pedidos) {
        const a = permitidos.find((x) => x.produtoId === prod.id && x.adicionalId === aid);
        if (!a) continue; // adicional que o produto não oferece: ignora
        await c.query(`insert into item_adicionais (item_id, adicional_id, nome, preco) values ($1,$2,$3,$4)`, [
          item!.id,
          a.adicionalId,
          a.nome,
          a.preco,
        ]);
      }
    }
    return (await carregarPedidos(c, [cm])).find((p) => p.id === ped!.id)!;
  });
}

// ------------------------------------------------------------------ KDS
function exigirSetor(ctx: Ctx, setorSlug: string) {
  const s = exigir(ctx, "cozinha", "bar");
  if (s.papel !== "admin" && s.papel !== setorSlug) {
    throw new ServiceError("Seu acesso não inclui este setor", "PROIBIDO");
  }
  return s;
}

export async function listarTickets(ctx: Ctx, setorSlug: string): Promise<TicketKds[]> {
  exigirSetor(ctx, setorSlug);
  const rows = await query<{
    pedidoId: string;
    numero: number;
    origem: "cliente" | "garcom" | "delivery";
    comandaNumero: number;
    clienteNome: string | null;
    criadoEm: string;
  } & Omit<ItemPedido, "adicionais">>(
    `select p.id as "pedidoId", p.numero, p.origem, c.numero as "comandaNumero", c.cliente_nome as "clienteNome", p.criado_em as "criadoEm",
            i.id, i.produto_id as "produtoId", i.nome, i.preco_unitario as "precoUnitario", i.quantidade,
            i.observacao, i.setor_id as "setorId", i.status
     from itens_pedido i
     join pedidos p on p.id = i.pedido_id
     join comandas c on c.id = p.comanda_id
     join setores s on s.id = i.setor_id
     where s.slug = $1 and c.status in ('aberta','aguardando_pagamento')
       and i.status not in ('entregue','cancelado')
     order by p.criado_em, p.numero, i.seq`,
    [setorSlug],
  );
  const adics = rows.length
    ? await query<{ itemId: string; adicionalId: string; nome: string; preco: number }>(
        `select item_id as "itemId", adicional_id as "adicionalId", nome, preco from item_adicionais
         where item_id = any($1) order by id`,
        [rows.map((r) => r.id)],
      )
    : [];

  const tickets = new Map<string, TicketKds>();
  for (const r of rows) {
    let t = tickets.get(r.pedidoId);
    if (!t) {
      t = {
        pedidoId: r.pedidoId,
        numero: r.numero,
        origem: r.origem,
        comandaNumero: r.comandaNumero,
        clienteNome: r.clienteNome ?? undefined,
        criadoEm: r.criadoEm,
        status: "recebido",
        itens: [],
      };
      tickets.set(r.pedidoId, t);
    }
    t.itens.push({
      id: r.id,
      produtoId: r.produtoId,
      nome: r.nome,
      precoUnitario: r.precoUnitario,
      quantidade: r.quantidade,
      observacao: r.observacao ?? undefined,
      setorId: r.setorId,
      status: r.status,
      adicionais: adics.filter((a) => a.itemId === r.id).map((a) => ({ adicionalId: a.adicionalId, nome: a.nome, preco: a.preco })),
    });
  }
  return [...tickets.values()].map((t) => ({ ...t, status: menorStatus(t.itens) }));
}

/** avança todos os itens do ticket (pedido + setor) para o próximo status */
export async function avancarTicket(ctx: Ctx, pedidoId: string, setorSlug: string): Promise<StatusPedido> {
  exigirSetor(ctx, setorSlug);
  return tx(async (c) => {
    const itens = await query<{ id: string; status: StatusPedido }>(
      `select i.id, i.status from itens_pedido i join setores s on s.id = i.setor_id
       where i.pedido_id = $1 and s.slug = $2 and i.status not in ('entregue','cancelado') for update of i`,
      [pedidoId, setorSlug],
      c,
    );
    if (!itens.length) throw new ServiceError("Pedido não encontrado", "NAO_ENCONTRADO");
    const atual = menorStatus(itens);
    const prox = PROXIMO_STATUS[atual];
    if (!prox) throw new ServiceError("Ticket já finalizado", "CONFLITO");
    await c.query(`update itens_pedido set status = $2 where id = any($1) and status = $3`, [
      itens.map((i) => i.id),
      prox,
      atual,
    ]);
    await c.query(`update pedidos set atualizado_em = now() where id = $1`, [pedidoId]);
    return prox;
  });
}

/** volta um passo (toque errado no KDS) */
export async function voltarTicket(ctx: Ctx, pedidoId: string, setorSlug: string): Promise<void> {
  exigirSetor(ctx, setorSlug);
  await tx(async (c) => {
    await c.query(
      `update itens_pedido i set status = case i.status when 'preparando' then 'recebido' else 'preparando' end
       from setores s
       where s.id = i.setor_id and s.slug = $2 and i.pedido_id = $1 and i.status in ('preparando','pronto')`,
      [pedidoId, setorSlug],
    );
    await c.query(`update pedidos set atualizado_em = now() where id = $1`, [pedidoId]);
  });
}

// ------------------------------------------------------------------ garçom
/** garçom confirma a entrega dos itens prontos de um pedido */
export async function marcarEntregue(ctx: Ctx, pedidoId: string): Promise<void> {
  exigir(ctx, "garcom");
  const r = await um(`select id from pedidos where id = $1`, [pedidoId]);
  if (!r) throw new ServiceError("Pedido não encontrado", "NAO_ENCONTRADO");
  await tx(async (c) => {
    await c.query(`update itens_pedido set status = 'entregue' where pedido_id = $1 and status = 'pronto'`, [pedidoId]);
    await c.query(`update pedidos set atualizado_em = now() where id = $1`, [pedidoId]);
  });
}

export async function cancelarItem(ctx: Ctx, pedidoId: string, itemId: string): Promise<void> {
  exigir(ctx, "garcom", "caixa");
  await tx(async (c) => {
    const r = await um<{ status: StatusPedido; comanda: string; produtoId: string; quantidade: number; estoqueBaixado: boolean }>(
      `select i.status, cm.status as comanda, i.produto_id as "produtoId", i.quantidade, i.estoque_baixado as "estoqueBaixado"
       from itens_pedido i join pedidos p on p.id = i.pedido_id join comandas cm on cm.id = p.comanda_id join produtos pr on pr.id=i.produto_id
       where i.id = $1 and i.pedido_id = $2 for update of i`,
      [itemId, pedidoId],
      c,
    );
    if (!r) throw new ServiceError("Item não encontrado", "NAO_ENCONTRADO");
    if (r.comanda === "fechada" || r.comanda === "cancelada") {
      throw new ServiceError("Comanda fechada não pode ser alterada", "PROIBIDO");
    }
    if (await um(`select id from divisoes_itens where item_id=$1`, [itemId], c)) {
      throw new ServiceError("Desfaça a divisão antes de cancelar este item", "CONFLITO");
    }
    if (r.status === "entregue") throw new ServiceError("Item já entregue. Peça ao caixa para ajustar a conta.", "PROIBIDO");
    await c.query(`update itens_pedido set status = 'cancelado' where id = $1`, [itemId]);
    if (r.estoqueBaixado) {
      await c.query(`update produtos set estoque=estoque+$2 where id=$1`, [r.produtoId, r.quantidade]);
      await c.query(`insert into movimentos_estoque (produto_id, usuario_id, tipo, motivo, quantidade, observacao) values ($1,$2,'entrada','venda_comanda_cancelada',$3,$4)`,
        [r.produtoId, ctx.sessao!.uid, r.quantidade, "Estorno de item cancelado na comanda"]);
      await c.query(`update itens_pedido set estoque_baixado=false where id=$1`, [itemId]);
    }
    await c.query(`update pedidos set atualizado_em = now() where id = $1`, [pedidoId]);
  });
}

/** Caixa/equipe corrige a quantidade ou o peso de um item em uma comanda ainda aberta. */
export async function editarQuantidadeItem(ctx: Ctx, pedidoId: string, itemId: string, valor: number): Promise<void> {
  const sessao = exigir(ctx, "admin", "caixa", "garcom");
  const quantidade = Number(valor);
  await tx(async (c) => {
    const item = await um<{ quantidade: number; unidade: string; status: StatusPedido; comanda: string; produtoId: string; controlaEstoque: boolean; estoqueBaixado: boolean }>(
      `select i.quantidade, pr.unidade, i.status, cm.status as comanda, pr.id as "produtoId", pr.controla_estoque as "controlaEstoque", i.estoque_baixado as "estoqueBaixado"
       from itens_pedido i join pedidos p on p.id=i.pedido_id join comandas cm on cm.id=p.comanda_id join produtos pr on pr.id=i.produto_id
       where i.id=$1 and i.pedido_id=$2 for update of i, cm, pr`, [itemId, pedidoId], c,
    );
    if (!item) throw new ServiceError("Item não encontrado", "NAO_ENCONTRADO");
    if (["fechada", "cancelada"].includes(item.comanda) || item.status === "cancelado") throw new ServiceError("Este item não pode mais ser alterado", "PROIBIDO");
    if (await um(`select id from divisoes_itens where item_id=$1`, [itemId], c)) {
      throw new ServiceError("Desfaça a divisão antes de alterar a quantidade deste item", "CONFLITO");
    }
    const porPeso = item.unidade.trim().toLowerCase() === "kg";
    if (!Number.isFinite(quantidade) || quantidade <= 0 || quantidade > 50 || (porPeso ? Math.abs(quantidade * 1000 - Math.round(quantidade * 1000)) > 1e-7 : !Number.isInteger(quantidade))) {
      throw new ServiceError(porPeso ? "Informe um peso válido com até três casas decimais" : "Informe uma quantidade inteira válida");
    }
    const delta = quantidade - item.quantidade;
    if (item.estoqueBaixado || item.controlaEstoque) {
      const ajuste = item.estoqueBaixado ? delta : quantidade;
      if (ajuste > 0) {
        const r = await um<{ estoque: number }>(`update produtos set estoque=estoque-$2 where id=$1 and estoque >= $2 returning estoque`, [item.produtoId, ajuste], c);
        if (!r) throw new ServiceError("Estoque insuficiente para aumentar essa quantidade");
      } else if (ajuste < 0) {
        await c.query(`update produtos set estoque=estoque+$2 where id=$1`, [item.produtoId, Math.abs(ajuste)]);
      }
      if (ajuste !== 0) await c.query(`insert into movimentos_estoque (produto_id, usuario_id, tipo, motivo, quantidade, observacao) values ($1,$2,$3,'ajuste_comanda',$4,$5)`,
        [item.produtoId, sessao.uid, ajuste > 0 ? "saida" : "entrada", Math.abs(ajuste), `Ajuste de quantidade no item ${itemId}`]);
      if (!item.estoqueBaixado) await c.query(`update itens_pedido set estoque_baixado=true where id=$1`, [itemId]);
    }
    await c.query(`update itens_pedido set quantidade=$3 where id=$1 and pedido_id=$2`, [itemId, pedidoId, quantidade]);
    await c.query(`update pedidos set atualizado_em=now() where id=$1`, [pedidoId]);
  });
}

/** feed de avisos do garçom: chamados, pedidos prontos e contas */
export async function notificacoesGarcom(ctx: Ctx): Promise<Notificacao[]> {
  exigir(ctx, "garcom");
  const out: Notificacao[] = [];
  const cms = await query<{ id: string; comandaNumero: number; clienteNome: string | null; status: string; chamando: boolean; chamadoEm: string | null; abertaEm: string }>(
    `select c.id, c.numero as "comandaNumero", c.cliente_nome as "clienteNome", c.status, c.chamando_garcom as chamando,
            c.chamado_em as "chamadoEm", c.aberta_em as "abertaEm"
     from comandas c
     where c.status in ('aberta','aguardando_pagamento')`,
  );
  for (const c of cms) {
    if (c.chamando && c.status === "aberta") {
      out.push({
        id: `ch_${c.id}`,
        tipo: "chamado",
        comandaNumero: c.comandaNumero,
        clienteNome: c.clienteNome ?? undefined,
        mensagem: "Cliente chamando o garçom",
        criadoEm: c.chamadoEm ?? c.abertaEm,
        refId: c.id,
      });
    }
    if (c.status === "aguardando_pagamento") {
      out.push({ id: `ct_${c.id}`, tipo: "conta", comandaNumero: c.comandaNumero, clienteNome: c.clienteNome ?? undefined, mensagem: "Pediu a conta", criadoEm: c.abertaEm, refId: c.id });
    }
  }
  const prontos = await query<{ pedidoId: string; comandaNumero: number; clienteNome: string | null; atualizadoEm: string; qtd: number; nome: string }>(
    `select p.id as "pedidoId", c.numero as "comandaNumero", c.cliente_nome as "clienteNome", p.atualizado_em as "atualizadoEm", i.quantidade as qtd, i.nome
     from itens_pedido i
     join pedidos p on p.id = i.pedido_id
     join comandas c on c.id = p.comanda_id
     where i.status = 'pronto' and c.status in ('aberta','aguardando_pagamento')
     order by p.criado_em, i.seq`,
  );
  const porPedido = new Map<string, typeof prontos>();
  for (const r of prontos) porPedido.set(r.pedidoId, [...(porPedido.get(r.pedidoId) ?? []), r]);
  for (const [pedidoId, rs] of porPedido) {
    out.push({
      id: `pr_${pedidoId}`,
      tipo: "pronto",
      comandaNumero: rs[0].comandaNumero,
      clienteNome: rs[0].clienteNome ?? undefined,
      mensagem: rs.map((r) => `${r.qtd}× ${r.nome}`).join(", "),
      criadoEm: rs[0].atualizadoEm,
      refId: pedidoId,
    });
  }
  const peso = { chamado: 0, pronto: 1, conta: 2 } as const;
  return out.sort((a, b) => peso[a.tipo] - peso[b.tipo] || a.criadoEm.localeCompare(b.criadoEm));
}
