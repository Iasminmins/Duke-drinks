import "server-only";
import { timingSafeEqual } from "node:crypto";

const BASE = "https://api.asaas.com/v3";
const USER_AGENT = "Comandou/1.0 (billing)";

export class AsaasError extends Error {
  constructor(message: string, readonly status?: number) { super(message); this.name = "AsaasError"; }
}

export function validarConfiguracaoAsaas() {
  const apiKey = process.env.ASAAS_API_KEY;
  const token = process.env.ASAAS_WEBHOOK_TOKEN;
  if (!apiKey) throw new AsaasError("Integração Asaas ainda não configurada no servidor.");
  if (!token || token.length < 32 || token.length > 255 || /\s/.test(token) || token === apiKey) {
    throw new AsaasError("O token de webhook do Asaas não está configurado corretamente.");
  }
}

export async function asaasRequest<T>(path: string, init: RequestInit = {}, timeoutMs = 20_000): Promise<T> {
  validarConfiguracaoAsaas();
  const key = process.env.ASAAS_API_KEY!;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${BASE}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        access_token: key,
        "Content-Type": "application/json",
        Accept: "application/json",
        "User-Agent": USER_AGENT,
        ...init.headers,
      },
      cache: "no-store",
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = Array.isArray(body?.errors)
        ? body.errors.map((e: { description?: string }) => e.description).filter(Boolean).join("; ")
        : "O Asaas não aceitou a solicitação.";
      throw new AsaasError(message, response.status);
    }
    return body as T;
  } catch (error) {
    if (error instanceof AsaasError) throw error;
    throw new AsaasError("Não foi possível confirmar a resposta do Asaas. Aguarde alguns minutos antes de tentar novamente.");
  } finally {
    clearTimeout(timer);
  }
}

export function tokenWebhookValido(recebido: string | null): boolean {
  const esperado = process.env.ASAAS_WEBHOOK_TOKEN;
  if (!esperado || !recebido || esperado.length < 32 || esperado.length > 255 || /\s/.test(esperado)) return false;
  if (esperado === process.env.ASAAS_API_KEY) return false;
  const a = Buffer.from(esperado);
  const b = Buffer.from(recebido);
  return a.length === b.length && timingSafeEqual(a, b);
}

export interface AsaasCustomer { id: string }
export async function localizarOuCriarCliente(input: { nome: string; email: string; telefone?: string | null; documento: string; grupoId: string }): Promise<AsaasCustomer> {
  const email = input.email.trim().toLowerCase();
  if (!email) throw new AsaasError("Cadastre o e-mail do responsável antes de contratar.");
  const found = await asaasRequest<{ data: AsaasCustomer[] }>(`/customers?email=${encodeURIComponent(email)}&limit=10`);
  const customer = found.data.find((c) => c.id);
  if (customer) return customer;
  return asaasRequest<AsaasCustomer>("/customers", {
    method: "POST",
    body: JSON.stringify({ name: input.nome, email, mobilePhone: input.telefone || undefined, cpfCnpj: input.documento, externalReference: input.grupoId }),
  });
}

export interface AsaasCheckout { id: string }
export function criarCheckoutRecorrente(input: {
  customerId: string; grupoId: string; valor: number; vencimento: string; baseUrl: string; operacaoId: string;
}): Promise<AsaasCheckout> {
  return asaasRequest<AsaasCheckout>("/checkouts", {
    method: "POST",
    body: JSON.stringify({
      billingTypes: ["CREDIT_CARD"], chargeTypes: ["RECURRENT"], minutesToExpire: 1440,
      customer: input.customerId, externalReference: input.operacaoId,
      callback: {
        successUrl: `${input.baseUrl}/assinatura?pagamento=aguardando`,
        cancelUrl: `${input.baseUrl}/assinatura?pagamento=cancelado`,
        expiredUrl: `${input.baseUrl}/assinatura?pagamento=expirado`,
      },
      items: [{ name: "Comandou Profissional", description: `Assinatura mensal (${input.grupoId})`, quantity: 1, value: input.valor }],
      subscription: { cycle: "MONTHLY", nextDueDate: input.vencimento },
    }),
  });
}

export interface AsaasSubscription { id: string; status?: string }
export function atualizarAssinaturaAsaas(subscriptionId: string, value: number) {
  return asaasRequest<AsaasSubscription>(`/subscriptions/${encodeURIComponent(subscriptionId)}`, {
    method: "PUT",
    body: JSON.stringify({ value, updatePendingPayments: false }),
  });
}

export function inativarAssinaturaAsaas(subscriptionId: string) {
  return asaasRequest<AsaasSubscription>(`/subscriptions/${encodeURIComponent(subscriptionId)}`, {
    method: "PUT",
    body: JSON.stringify({ status: "INACTIVE" }),
  });
}

export async function criarAssinaturaManual(input: {
  customerId: string; grupoId: string; valor: number; vencimento: string; metodo: "PIX" | "BOLETO"; operacaoId: string;
}): Promise<{ subscription: AsaasSubscription; invoiceUrl?: string; paymentId?: string; pixQrCode?: string; pixCopiaECola?: string }> {
  const subscription = await asaasRequest<AsaasSubscription>("/subscriptions", {
    method: "POST",
    body: JSON.stringify({
      customer: input.customerId, billingType: input.metodo, value: input.valor,
      nextDueDate: input.vencimento, cycle: "MONTHLY",
      description: "Assinatura mensal Comandou Profissional", externalReference: input.operacaoId,
    }),
  });
  const payments = await asaasRequest<{ data: Array<{ id: string; invoiceUrl?: string }> }>(`/subscriptions/${encodeURIComponent(subscription.id)}/payments?limit=1`);
  const payment = payments.data[0];
  if (!payment) return { subscription };
  if (input.metodo === "PIX") {
    const pix = await asaasRequest<{ encodedImage?: string; payload?: string }>(`/payments/${encodeURIComponent(payment.id)}/pixQrCode`);
    return { subscription, paymentId: payment.id, invoiceUrl: payment.invoiceUrl, pixQrCode: pix.encodedImage, pixCopiaECola: pix.payload };
  }
  return { subscription, paymentId: payment.id, invoiceUrl: payment.invoiceUrl };
}
