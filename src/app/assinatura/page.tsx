"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useEffect } from "react";
import { ArrowLeft, Copy, ExternalLink, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { Logo } from "@/components/brand/logo";
import { useMarca } from "@/components/brand/marca";
import { RoleGuard } from "@/components/layout/role-guard";
import { Button } from "@/components/ui/button";
import { SkeletonLista } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/empty-state";
import { precoProfissionalPorQuantidade, PRODUTO } from "@/lib/planos";
import { formatBRL } from "@/lib/format";
import { mascaraCpfCnpj, validarCpfCnpj } from "@/lib/documento-brasil";
import { PAPEL_HOME } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { alterarQuantidadeAssinatura, cancelarAssinatura, getAssinatura, iniciarAssinatura, solicitarEstabelecimentos } from "@/services/plataforma.service";
import { useSession } from "@/stores/session";

const STATUS: Record<string, string> = {
  trial: "Período de teste",
  ativo: "Assinatura ativa",
  suspenso: "Suspensa",
  cancelado: "Cancelada",
};

const data = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "—");

export default function AssinaturaPage() {
  return (
    <RoleGuard papeis={["admin", "caixa", "garcom", "cozinha", "bar"]}>
      <Conteudo />
    </RoleGuard>
  );
}

function Conteudo() {
  const marca = useMarca();
  const usuario = useSession((s) => s.usuario);
  const qc = useQueryClient();
  const [quantidadeSelecionada, setQuantidadeSelecionada] = useState<number | null>(null);
  const [metodoPagamento, setMetodoPagamento] = useState<"CREDIT_CARD" | "PIX" | "BOLETO">("CREDIT_CARD");
  const [documento, setDocumento] = useState("");
  const q = useQuery({ queryKey: ["assinatura"], queryFn: getAssinatura });
  const a = q.data;
  useEffect(() => { if (a?.responsavelDocumento && !documento) setDocumento(mascaraCpfCnpj(a.responsavelDocumento)); }, [a?.responsavelDocumento, documento]);
  const quantidadePadrao = a?.asaasStatus === "ativa" && a.quantidadeEstabelecimentos !== a.quantidadeContratada
    ? a.quantidadeEstabelecimentos ?? 1
    : a?.quantidadeContratada ?? a?.quantidadeEstabelecimentos ?? 1;
  const quantidadeEstabelecimentos = quantidadeSelecionada ?? quantidadePadrao;
  const setQuantidadeEstabelecimentos = setQuantidadeSelecionada;
  const totalProfissional = precoProfissionalPorQuantidade(quantidadeEstabelecimentos);
  const solicitacao = useMutation({
    mutationFn: () => solicitarEstabelecimentos(quantidadeEstabelecimentos),
    onSuccess: (resultado) => {
      toast.success(`Solicitação registrada: ${resultado.quantidade} ${resultado.quantidade === 1 ? "estabelecimento" : "estabelecimentos"}.`);
      void qc.invalidateQueries({ queryKey: ["assinatura"] });
    },
    onError: (erro) => toast.error(erro instanceof Error ? erro.message : "Não foi possível enviar a solicitação."),
  });
  const contratacao = useMutation({
    mutationFn: () => iniciarAssinatura(metodoPagamento, quantidadeEstabelecimentos, documento),
    onSuccess: (resultado) => {
      void qc.invalidateQueries({ queryKey: ["assinatura"] });
      if (resultado.url) window.location.assign(resultado.url);
      else toast.success("Cobrança criada. Pague e aguarde a confirmação do Asaas para liberar a assinatura.");
    },
    onError: (erro) => toast.error(erro instanceof Error ? erro.message : "Não foi possível iniciar a assinatura."),
  });
  const alteracao = useMutation({
    mutationFn: () => alterarQuantidadeAssinatura(quantidadeEstabelecimentos),
    onSuccess: (resultado) => {
      toast.success(`Plano atualizado para ${formatBRL(resultado.valorMensal)}/mês a partir do próximo ciclo.`);
      setQuantidadeSelecionada(null);
      void qc.invalidateQueries({ queryKey: ["assinatura"] });
    },
    onError: (erro) => toast.error(erro instanceof Error ? erro.message : "Não foi possível atualizar o plano."),
  });
  const cancelamento = useMutation({
    mutationFn: cancelarAssinatura,
    onSuccess: () => {
      toast.success("Renovação cancelada. Seu acesso e seus dados permanecem até o fim do período contratado e da tolerância.");
      void qc.invalidateQueries({ queryKey: ["assinatura"] });
    },
    onError: (erro) => toast.error(erro instanceof Error ? erro.message : "Não foi possível cancelar a renovação."),
  });

  const msgWhats = encodeURIComponent(
    `Olá! Quero ${a?.status === "trial" ? "assinar" : "renovar"} o ${PRODUTO.nome} para ${quantidadeEstabelecimentos} ${quantidadeEstabelecimentos === 1 ? "estabelecimento" : "estabelecimentos"} (${marca?.nome ?? "meu negócio"}, ${marca?.slug}). Total estimado do Profissional: ${formatBRL(totalProfissional)}/mês.`,
  );

  return (
    <main className="bg-pub min-h-dvh px-4 py-8">
      <div className="mx-auto max-w-3xl">
        <div className="flex items-center justify-between">
          {a?.liberado && usuario ? (
            <Link href={PAPEL_HOME[usuario.papel]} className="inline-flex items-center gap-2 text-sm text-muted hover:text-cream">
              <ArrowLeft className="h-4 w-4" /> Voltar
            </Link>
          ) : (
            <span />
          )}
          <Logo compacto />
        </div>

        <h1 className="mt-8 font-display text-5xl leading-none">Assinatura</h1>
        {q.isLoading && <SkeletonLista linhas={3} className="mt-6" />}
        {q.isError && <ErrorState onRetry={() => q.refetch()} />}

        {a && (
          <>
            <section className={cn("mt-6 rounded-card border p-5", a.liberado ? "border-line bg-surface" : "border-red/60 bg-red-soft")}>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-subtle">Plano atual</p>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold">{a.asaasStatus === "cancelada" ? "Renovação cancelada" : STATUS[a.status] ?? a.status}</p>
              <p className="mt-2 text-2xl font-semibold">
                Plano {a.planoNome} · {formatBRL(a.precoMensal)}/mês
              </p>
              {!a.liberado && (
                <p className="mt-2 text-cream">{a.motivo} O sistema volta a funcionar assim que o pagamento for confirmado.</p>
              )}
              {a.liberado && a.status === "trial" && a.motivo && (
                <p className="mt-2 text-muted">
                  O teste terminou. Você tem <b className="text-cream">{a.diasRestantes} {a.diasRestantes === 1 ? "dia" : "dias"}</b> para pagar a primeira cobrança. Depois desse prazo, o acesso fica bloqueado até a confirmação do pagamento; seus dados permanecem salvos.
                </p>
              )}
              {a.liberado && a.status === "trial" && !a.motivo && (
                <p className="mt-2 text-muted">
                  Seu teste vai até <b className="text-cream">{data(a.trialAte)}</b>
                  {a.diasRestantes !== null && (
                    <> ({a.diasRestantes} {a.diasRestantes === 1 ? "dia" : "dias"})</>
                  )}
                  . Tudo liberado até lá.
                </p>
              )}
              {a.liberado && a.status === "ativo" && a.pagoAte && (
                <p className="mt-2 text-muted">
                  Pago até <b className="text-cream">{data(a.pagoAte)}</b>.
                </p>
              )}
            </section>

            <section className="mt-6 rounded-card border border-line bg-surface p-5">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-subtle">Escolha seu plano</p>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                {[1, 2, 3].map((n) => (
                  <button key={n} type="button" onClick={() => setQuantidadeEstabelecimentos(n)}
                    className={cn("rounded-card border p-4 text-left transition-colors", quantidadeEstabelecimentos === n ? "border-gold bg-gold/10" : "border-line bg-bg hover:border-gold/50")}>
                    <span className="block text-sm text-muted">{n} {n === 1 ? "estabelecimento" : "estabelecimentos"}</span>
                    <span className="mt-1 block text-2xl font-semibold">{formatBRL(precoProfissionalPorQuantidade(n))}<small className="text-sm font-normal text-muted">/mês</small></span>
                  </button>
                ))}
              </div>
              <p className="mt-3 text-xs text-muted">Cada estabelecimento adicional custa R$ 120/mês. {quantidadeEstabelecimentos > 3 ? `Plano selecionado: ${quantidadeEstabelecimentos} estabelecimentos por ${formatBRL(totalProfissional)}/mês.` : ""}</p>
              {quantidadeEstabelecimentos >= 3 && <label className="mt-3 block text-sm">Mais de 3 estabelecimentos?
                <select aria-label="Quantidade de estabelecimentos" value={quantidadeEstabelecimentos} onChange={(e) => setQuantidadeEstabelecimentos(Number(e.target.value))} className="ml-2 h-10 rounded-[10px] border border-line bg-bg px-3 text-cream">
                  {[3, ...Array.from({ length: 17 }, (_, i) => i + 4)].map((n) => <option key={n} value={n}>{n} · {formatBRL(precoProfissionalPorQuantidade(n))}/mês</option>)}
                </select>
              </label>}
            </section>

            <section className="mt-6 rounded-card border border-line bg-surface p-5">
              <p className="font-semibold">Forma de pagamento</p>
              <label htmlFor="assinatura-documento" className="mt-4 block text-sm font-medium text-muted">CPF ou CNPJ da empresa</label>
              <input id="assinatura-documento" inputMode="numeric" autoComplete="off" required value={documento} onChange={(e) => setDocumento(mascaraCpfCnpj(e.target.value))} placeholder="000.000.000-00 ou 00.000.000/0000-00" aria-invalid={documento.length > 0 && !validarCpfCnpj(documento)} className="mt-1.5 h-11 w-full rounded-[10px] border border-line bg-bg-soft px-3 text-cream focus:border-gold focus:outline-none" />
              <div className="mt-3 flex flex-wrap gap-2">
                {([ ["CREDIT_CARD", "Cartão de crédito"], ["PIX", "Pix mensal"], ["BOLETO", "Boleto mensal"] ] as const).map(([id, label]) => (
                  <button key={id} type="button" onClick={() => setMetodoPagamento(id)} className={cn("rounded-full border px-4 py-2 text-sm", metodoPagamento === id ? "border-gold bg-gold/10 text-cream" : "border-line text-muted")}>{label}</button>
                ))}
              </div>
              {usuario?.papel === "admin" && a.asaasStatus !== "ativa" && a.asaasStatus !== "pendente" && a.asaasStatus !== "criando" && a.asaasStatus !== "cancelada" && (
                <Button className="mt-4" loading={contratacao.isPending} disabled={!validarCpfCnpj(documento)} onClick={() => contratacao.mutate()}>
                  Contratar por {formatBRL(totalProfissional)}/mês
                </Button>
              )}
              {usuario?.papel === "admin" && a.asaasStatus === "ativa" && a.quantidadeContratada !== quantidadeEstabelecimentos && (
                <Button className="mt-4" loading={alteracao.isPending} onClick={() => alteracao.mutate()}>
                  Atualizar para {formatBRL(totalProfissional)}/mês no próximo ciclo
                </Button>
              )}
              {usuario?.papel === "admin" && a.asaasStatus === "ativa" && (
                <Button className="mt-4 ml-2" variant="secondary" loading={cancelamento.isPending} onClick={() => {
                  if (window.confirm("Cancelar as próximas renovações? O acesso continua até o período pago e mais 7 dias.")) cancelamento.mutate();
                }}>
                  Cancelar renovação
                </Button>
              )}
              {(a.asaasStatus === "pendente" || a.asaasStatus === "criando") && (
                <p className="mt-4 text-sm text-gold">Contratação pendente. Depois do pagamento, aguarde a confirmação automática do Asaas. Seu acesso só muda após a confirmação.</p>
              )}
              {a.invoiceUrl && <a className="mt-4 inline-flex items-center gap-2 text-sm text-gold underline" href={a.invoiceUrl} target="_blank" rel="noreferrer">Abrir cobrança <ExternalLink className="h-4 w-4" /></a>}
              {a.checkoutUrl && <a className="mt-4 inline-flex items-center gap-2 text-sm text-gold underline" href={a.checkoutUrl} target="_blank" rel="noreferrer">Continuar no checkout <ExternalLink className="h-4 w-4" /></a>}
              {a.asaasStatus === "cancelada" && <p className="mt-3 text-sm text-muted">As próximas cobranças foram interrompidas. Seu acesso permanece até o período já pago e mais 7 dias; os dados ficam preservados.</p>}
              {(a.pixQrCode || contratacao.data?.pixQrCode) && <img className="mt-4 max-w-48 rounded bg-white p-2" alt="QR Code Pix da assinatura" src={`data:image/png;base64,${a.pixQrCode ?? contratacao.data?.pixQrCode}`} />}
              {(a.pixCopiaECola || contratacao.data?.pixCopiaECola) && <div className="mt-3 flex gap-2"><code className="max-w-full break-all rounded bg-bg p-2 text-xs">{a.pixCopiaECola ?? contratacao.data?.pixCopiaECola}</code><Button variant="secondary" onClick={() => { void navigator.clipboard.writeText((a.pixCopiaECola ?? contratacao.data?.pixCopiaECola) || ""); toast.success("Pix copia e cola copiado"); }}><Copy className="h-4 w-4" /></Button></div>}
            </section>

            <section className="mt-6 rounded-card border border-line bg-bg-soft p-5">
              <p className="font-semibold">Contratar ou solicitar inclusão</p>
              <p className="mt-1 text-sm text-muted">
                {solicitacao.data
                  ? "Solicitação enviada para análise. Ela não altera a assinatura nem libera acesso a outros estabelecimentos; a equipe confirmará os próximos passos."
                  : quantidadeEstabelecimentos === 1
                    ? "Envie seu pedido de contratação. A equipe confirmará o valor e as instruções de pagamento antes de ativar a assinatura."
                    : "Solicite a inclusão de estabelecimentos. A simulação não muda seu acesso: a equipe confirma a possibilidade, o valor e a ativação depois de validar os acessos por loja."}
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                {usuario?.papel === "admin" && quantidadeEstabelecimentos > 1 && (
                  <Button variant="secondary" loading={solicitacao.isPending} onClick={() => solicitacao.mutate()}>
                    Solicitar inclusão de estabelecimentos
                  </Button>
                )}
                {a.pixChave && quantidadeEstabelecimentos === 1 && (
                  <Button
                    variant="secondary"
                    onClick={() => {
                      void navigator.clipboard.writeText(a.pixChave!);
                      toast.success("Chave Pix copiada");
                    }}
                  >
                    <Copy className="h-4 w-4" /> Copiar chave Pix
                  </Button>
                )}
                {a.whatsapp && (
                  <a
                    href={`https://wa.me/${a.whatsapp.replace(/\D/g, "")}?text=${msgWhats}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-11 items-center gap-2 rounded-[10px] bg-gold px-4 text-sm font-semibold text-bg"
                  >
                    <MessageCircle className="h-4 w-4" /> Falar no WhatsApp
                  </a>
                )}
                {!a.whatsapp && <p className="text-sm text-subtle">Contato comercial não configurado. Envie sua solicitação acima para a equipe.</p>}
              </div>
            </section>
          </>
        )}
      </div>
    </main>
  );
}
