import "server-only";
import { randomUUID } from "node:crypto";
import type { Ctx } from "@/server/comum";
import { exigir, exigirTenant } from "@/server/comum";
import { poolPlataforma } from "@/server/db";
import { esquecerTenant } from "@/server/tenant";
import { AsaasError, atualizarAssinaturaAsaas, criarAssinaturaManual, criarCheckoutRecorrente, inativarAssinaturaAsaas, localizarOuCriarCliente, validarConfiguracaoAsaas } from "@/server/asaas";
import { precoProfissionalPorQuantidade } from "@/lib/planos";
import { validarCpfCnpj } from "@/lib/documento-brasil";

type Metodo = "CREDIT_CARD" | "PIX" | "BOLETO";
const mesSeguinte = (iso: string) => {
  const [year, month, day] = iso.split("-").map(Number);
  const targetMonth = month === 12 ? 1 : month + 1;
  const targetYear = month === 12 ? year + 1 : year;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  return `${targetYear}-${String(targetMonth).padStart(2, "0")}-${String(Math.min(day, lastDay)).padStart(2, "0")}`;
};
const dataAsaas = (iso: string | null) => {
  const hoje = new Date();
  const candidata = iso ? new Date(iso) : hoje;
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" });
  const dataLocal = (d: Date) => {
    const partes = Object.fromEntries(fmt.formatToParts(d).map((p) => [p.type, p.value]));
    return `${partes.year}-${partes.month}-${partes.day}`;
  };
  return dataLocal(candidata) < dataLocal(hoje) ? dataLocal(hoje) : dataLocal(candidata);
};

export async function iniciarAssinatura(ctx: Ctx, metodo: Metodo, quantidadeDesejada?: number, documentoInformado?: string) {
  exigir(ctx, "admin");
  const tenant = exigirTenant(ctx);
  const documento = String(documentoInformado ?? "").replace(/\D/g, "");
  if (!validarCpfCnpj(documento)) throw new AsaasError("Informe um CPF ou CNPJ válido da empresa.");
  await poolPlataforma().query(`update tenants set responsavel_documento=$2 where id=$1`, [tenant.id, documento]);
  validarConfiguracaoAsaas();
  if (!["CREDIT_CARD", "PIX", "BOLETO"].includes(metodo)) throw new AsaasError("Escolha cartão, Pix ou boleto.");
  const db = poolPlataforma();
  const grupo = await db.query<{ grupoId: string; quantidade: number; nome: string; email: string; celular: string | null; documento: string | null; trialAte: string | null }>(
    `select t.grupo_id as "grupoId", coalesce(t.responsavel_nome, t.slug) as nome,
            coalesce(t.responsavel_email, '') as email, t.responsavel_celular as celular, t.responsavel_documento as documento,
            t.trial_ate as "trialAte",
            (select count(*)::int from tenants g where g.grupo_id=t.grupo_id and g.status <> 'cancelado') as quantidade
       from tenants t where t.id=$1`, [tenant.id]);
  const dados = grupo.rows[0];
  if (!dados) throw new AsaasError("Não encontrei o grupo desta empresa.");
  if (!dados.documento) throw new AsaasError("Informe o CPF ou CNPJ da empresa antes de contratar.");
  const quantidade = Number.isInteger(quantidadeDesejada) ? Number(quantidadeDesejada) : Math.max(1, dados.quantidade);
  if (quantidade < dados.quantidade) throw new AsaasError(`Este grupo já tem ${dados.quantidade} estabelecimentos vinculados.`);
  if (quantidade > 20) throw new AsaasError("O limite atual é de 20 estabelecimentos por grupo.");
  if (quantidade < 1) throw new AsaasError("Escolha ao menos um estabelecimento.");
  const vencimento = dataAsaas(dados.trialAte);
  const valor = precoProfissionalPorQuantidade(quantidade);
  const operacaoId = randomUUID();

  const anterior = await db.query<{ status: string; checkoutUrl: string | null; invoiceUrl: string | null }>(
    `select status, checkout_url as "checkoutUrl", invoice_url as "invoiceUrl"
       from assinaturas_asaas where grupo_id=$1`, [dados.grupoId]);
  if (anterior.rows[0]) {
    const b = anterior.rows[0];
    if (b.status === "ativa") throw new AsaasError("Este grupo já tem uma assinatura ativa.");
    if (b.status === "cancelada") throw new AsaasError("Esta assinatura foi cancelada. Fale com o suporte para contratar novamente.");
    if (b.checkoutUrl || b.invoiceUrl) return { status: "pendente" as const, url: b.checkoutUrl ?? undefined, invoiceUrl: b.invoiceUrl ?? undefined };
    if (b.status !== "erro") throw new AsaasError("Já existe uma contratação em processamento. Aguarde alguns minutos para evitar cobrança duplicada.");
    await db.query(
      `update assinaturas_asaas set metodo=$2, quantidade=$3, valor_mensal=$4, proximo_vencimento=$5, operacao_id=$6, status='criando', atualizado_em=now()
        where grupo_id=$1`, [dados.grupoId, metodo, quantidade, valor, vencimento, operacaoId]);
  } else {
    await db.query(
      `insert into assinaturas_asaas (grupo_id, tenant_id, metodo, quantidade, valor_mensal, status, proximo_vencimento, operacao_id)
       values ($1,$2,$3,$4,$5,'criando',$6,$7)`,
      [dados.grupoId, tenant.id, metodo, quantidade, valor, vencimento, operacaoId]);
  }

  try {
    const customer = await localizarOuCriarCliente({ nome: dados.nome, email: dados.email, telefone: dados.celular, documento: dados.documento, grupoId: dados.grupoId });
    let subscriptionId: string | null = null;
    let checkoutId: string | null = null;
    let url: string | undefined;
    let invoiceUrl: string | undefined;
    let paymentId: string | undefined;
    let pixQrCode: string | undefined;
    let pixCopiaECola: string | undefined;
    if (metodo === "CREDIT_CARD") {
      const checkout = await criarCheckoutRecorrente({
        customerId: customer.id, grupoId: dados.grupoId, valor, vencimento,
        baseUrl: process.env.NEXT_PUBLIC_APP_URL || "https://comandou-tech.vercel.app", operacaoId,
      });
      checkoutId = checkout.id;
      url = `https://asaas.com/checkoutSession/show?id=${encodeURIComponent(checkout.id)}`;
    } else {
      const created = await criarAssinaturaManual({ customerId: customer.id, grupoId: dados.grupoId, valor, vencimento, metodo, operacaoId });
      subscriptionId = created.subscription.id;
      invoiceUrl = created.invoiceUrl;
      paymentId = created.paymentId;
      pixQrCode = created.pixQrCode;
      pixCopiaECola = created.pixCopiaECola;
    }
    await db.query(
      `update assinaturas_asaas set customer_id=$2, subscription_id=$3, checkout_id=$4,
          status='pendente', checkout_url=$5, invoice_url=$6, pix_qr_code=$7, pix_copia_e_cola=$8, atualizado_em=now() where grupo_id=$1`,
      [dados.grupoId, customer.id, subscriptionId, checkoutId, url ?? null, invoiceUrl ?? null, pixQrCode ?? null, pixCopiaECola ?? null]);
    if (paymentId) {
      await db.query(
        `insert into asaas_pagamentos(payment_id, grupo_id, subscription_id, vencimento, status)
         values ($1,$2,$3,$4,'PENDING') on conflict (payment_id) do nothing`,
        [paymentId, dados.grupoId, subscriptionId, vencimento]);
    }
    return { status: "pendente" as const, url, invoiceUrl, pixQrCode, pixCopiaECola };
  } catch (e) {
    // Mantém a reserva se houve timeout; ela bloqueia retries que poderiam duplicar a cobrança.
    if (e instanceof AsaasError && e.status && e.status < 500) {
      await db.query(`update assinaturas_asaas set status='erro', atualizado_em=now() where grupo_id=$1`, [dados.grupoId]);
    }
    throw e;
  }
}

export async function alterarQuantidadeAssinatura(ctx: Ctx, quantidadeDesejada: number) {
  exigir(ctx, "admin");
  const tenant = exigirTenant(ctx);
  validarConfiguracaoAsaas();
  const db = poolPlataforma();
  const r = await db.query<{ grupoId: string; assinaturaId: string | null; atual: number; status: string }>(
    `select t.grupo_id as "grupoId", a.subscription_id as "assinaturaId", a.quantidade as atual, a.status
       from tenants t join assinaturas_asaas a on a.grupo_id=t.grupo_id where t.id=$1`, [tenant.id]);
  const b = r.rows[0];
  if (!b || b.status !== "ativa" || !b.assinaturaId) throw new AsaasError("Não há assinatura ativa para atualizar.");
  const linked = await db.query<{ n: number }>(`select count(*)::int as n from tenants where grupo_id=$1 and status <> 'cancelado'`, [b.grupoId]);
  const quantidade = Number(quantidadeDesejada);
  if (!Number.isInteger(quantidade) || quantidade < Number(linked.rows[0].n) || quantidade > 20) {
    throw new AsaasError(`A quantidade deve cobrir as ${linked.rows[0].n} lojas vinculadas (limite de 20).`);
  }
  const valor = precoProfissionalPorQuantidade(quantidade);
  await atualizarAssinaturaAsaas(b.assinaturaId, valor);
  await db.query(`update assinaturas_asaas set quantidade=$2, valor_mensal=$3, atualizado_em=now() where grupo_id=$1`, [b.grupoId, quantidade, valor]);
  return { quantidade, valorMensal: valor, quando: "próximo ciclo" as const };
}

export async function cancelarAssinatura(ctx: Ctx) {
  exigir(ctx, "admin");
  const tenant = exigirTenant(ctx);
  validarConfiguracaoAsaas();
  const db = poolPlataforma();
  const r = await db.query<{ grupoId: string; assinaturaId: string | null; status: string }>(
    `select t.grupo_id as "grupoId", a.subscription_id as "assinaturaId", a.status
       from tenants t join assinaturas_asaas a on a.grupo_id=t.grupo_id where t.id=$1`, [tenant.id]);
  const b = r.rows[0];
  if (!b || b.status !== "ativa" || !b.assinaturaId) throw new AsaasError("Não há assinatura ativa para cancelar.");
  await inativarAssinaturaAsaas(b.assinaturaId);
  await db.query(`update assinaturas_asaas set status='cancelada', atualizado_em=now() where grupo_id=$1`, [b.grupoId]);
  // O status local dos estabelecimentos e os dados permanecem intactos até pago_ate + 7 dias.
  return { cancelada: true };
}

/** Ajusta a renovação seguinte quando a equipe vincula ou desvincula uma loja do grupo. */
export async function sincronizarPrecoGrupoAsaas(grupoId: string, quantidade: number) {
  const db = poolPlataforma();
  const r = await db.query<{ assinaturaId: string | null; atual: number; status: string }>(
    `select subscription_id as "assinaturaId", quantidade as atual, status from assinaturas_asaas where grupo_id=$1`, [grupoId]);
  const b = r.rows[0];
  if (!b || b.status !== "ativa" || !b.assinaturaId || b.atual === quantidade) return;
  if (quantidade < 1 || quantidade > 20) throw new AsaasError("Quantidade de lojas fora do limite de cobrança.");
  const valor = precoProfissionalPorQuantidade(quantidade);
  await atualizarAssinaturaAsaas(b.assinaturaId, valor);
  await db.query(`update assinaturas_asaas set quantidade=$2, valor_mensal=$3, atualizado_em=now() where grupo_id=$1`, [grupoId, quantidade, valor]);
}

type Webhook = {
  id: string;
  event: string;
  payment?: { id?: string; subscription?: string | null; externalReference?: string | null; dueDate?: string; status?: string };
  subscription?: { id?: string; externalReference?: string | null; status?: string };
  checkout?: { id?: string; status?: string };
};

const PAGOS = new Set(["PAYMENT_CONFIRMED", "PAYMENT_RECEIVED"]);
const REGISTRAR = new Set([
  ...PAGOS, "PAYMENT_CREATED", "PAYMENT_OVERDUE", "PAYMENT_REFUNDED", "PAYMENT_PARTIALLY_REFUNDED",
  "PAYMENT_CHARGEBACK_REQUESTED", "PAYMENT_CHARGEBACK_DISPUTE", "PAYMENT_AWAITING_CHARGEBACK_REVERSAL",
  "PAYMENT_RESTORED", "CHECKOUT_CREATED", "CHECKOUT_PAID", "CHECKOUT_CANCELED", "CHECKOUT_EXPIRED",
  "SUBSCRIPTION_CREATED", "SUBSCRIPTION_UPDATED", "SUBSCRIPTION_INACTIVATED", "SUBSCRIPTION_DELETED",
]);

export async function processarEventoAsaas(evento: Webhook) {
  if (!evento?.id || !evento.event) throw new AsaasError("Evento sem identificador ou tipo.");
  const db = poolPlataforma();
  const client = await db.connect();
  try {
    await client.query("begin");
    const inserted = await client.query(
      `insert into asaas_webhook_eventos(evento_id,tipo,recurso_id) values ($1,$2,$3)
       on conflict(evento_id) do nothing returning evento_id`,
      [evento.id, evento.event, evento.payment?.id ?? evento.subscription?.id ?? evento.checkout?.id ?? null]);
    if (!inserted.rowCount) {
      const prior = await client.query(`select processado_em from asaas_webhook_eventos where evento_id=$1`, [evento.id]);
      if (prior.rows[0]?.processado_em) { await client.query("commit"); return; }
      // A falha anterior fez rollback do evento todo; não há registro pendente parcial.
      await client.query("commit"); return;
    }
    if (REGISTRAR.has(evento.event)) {
      const opId = evento.subscription?.externalReference;
      if (evento.event.startsWith("SUBSCRIPTION_") && evento.subscription?.id && opId) {
        await client.query(
          `update assinaturas_asaas set subscription_id=$2, atualizado_em=now()
            where operacao_id=$1 and subscription_id is null`, [opId, evento.subscription.id]);
      }

      const pagamento = evento.payment;
      if (pagamento?.id) {
        const sub = pagamento.subscription ?? null;
        const assinatura = await client.query<{ grupoId: string; paidAte: string | null }>(
          `select grupo_id as "grupoId", pago_ate as "paidAte" from assinaturas_asaas
            where subscription_id=$1 or operacao_id=$2 limit 1`, [sub ?? "", pagamento.externalReference ?? ""]);
        const relacao = assinatura.rows[0];
        if (relacao) {
          const venc = pagamento.dueDate ?? new Date().toISOString().slice(0,10);
          let confirmado = false;
          if (PAGOS.has(evento.event)) {
            const pagoAte = mesSeguinte(venc);
            const novo = await client.query(
              `insert into asaas_pagamentos(payment_id,grupo_id,subscription_id,vencimento,status,pago_ate)
               values ($1,$2,$3,$4,$5,($6::date + time '23:59') at time zone 'America/Sao_Paulo')
               on conflict(payment_id) do nothing returning payment_id`,
              [pagamento.id, relacao.grupoId, sub, venc, evento.event, pagoAte]);
            confirmado = Boolean(novo.rowCount);
          } else {
            await client.query(
              `insert into asaas_pagamentos(payment_id,grupo_id,subscription_id,vencimento,status)
               values ($1,$2,$3,$4,$5) on conflict(payment_id) do update set status=excluded.status, atualizado_em=now()`,
              [pagamento.id, relacao.grupoId, sub, venc, evento.event]);
          }
          if (confirmado) {
            const pagoAte = mesSeguinte(venc);
            await client.query(
              `update assinaturas_asaas set status='ativa', pago_ate=greatest(coalesce(pago_ate,'epoch'::timestamptz), ($2::date + time '23:59') at time zone 'America/Sao_Paulo'), atualizado_em=now()
                where grupo_id=$1`, [relacao.grupoId, pagoAte]);
            await client.query(
              `update tenants set status='ativo', pago_ate=greatest(coalesce(pago_ate,'epoch'::timestamptz),($2::date + time '23:59') at time zone 'America/Sao_Paulo')
                where grupo_id=$1`, [relacao.grupoId, pagoAte]);
          }
        }
      }
    }
    await client.query(`update asaas_webhook_eventos set processado_em=now() where evento_id=$1`, [evento.id]);
    await client.query("commit");
    if (PAGOS.has(evento.event)) esquecerTenant();
  } catch (e) {
    await client.query("rollback");
    throw e;
  } finally { client.release(); }
}

export function validarTipoEvento(body: unknown): body is Webhook {
  return Boolean(body && typeof body === "object" && typeof (body as Webhook).id === "string" && typeof (body as Webhook).event === "string");
}
