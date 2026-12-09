"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Ban, Banknote, Pencil, Printer, Save, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { MoneyInput } from "@/components/ui/money-input";
import { StatusBadge } from "@/components/ui/status-badge";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { PagamentoDialog } from "./pagamento-dialog";
import { EstornoDialog } from "./estorno-dialog";
import { ajustarComanda, cancelarComanda, editarDadosHistoricoComanda, fecharComandaComDescontoTotal, reabrirComanda } from "@/services/comandas.service";
import { cancelarItem, editarQuantidadeItem } from "@/services/pedidos.service";
import { useSession } from "@/stores/session";
import { FORMA_LABEL } from "@/lib/labels";
import { formatBRL, formatHora } from "@/lib/format";
import { totalItem } from "@/lib/calc";
import { mensagemErro } from "@/lib/errors";
import { cn } from "@/lib/utils";
import type { ComandaDetalhada, Pagamento } from "@/types";

export function ComandaDetalhe({
  comanda,
  taxaPercent,
  caixaAberto,
  somenteLeitura,
  edicaoHistorico,
}: {
  comanda: ComandaDetalhada;
  taxaPercent: number;
  caixaAberto: boolean;
  somenteLeitura?: boolean;
  edicaoHistorico?: boolean;
}) {
  const usuario = useSession((s) => s.usuario)!;
  const router = useRouter();
  const qc = useQueryClient();
  const [pagar, setPagar] = useState(false);
  const [imprimir, setImprimir] = useState(0);
  const [fecharDesconto, setFecharDesconto] = useState(false);
  const [estornar, setEstornar] = useState<Pagamento | null>(null);
  const [cancelar, setCancelar] = useState(false);
  const [itemParaCancelar, setItemParaCancelar] = useState<{ pedidoId: string; itemId: string; nome: string } | null>(null);
  const [desconto, setDesconto] = useState(comanda.desconto);
  const [clienteNome, setClienteNome] = useState(comanda.clienteNome ?? "");
  const [clienteCelular, setClienteCelular] = useState(comanda.clienteCelular ?? "");
  const [observacaoFechamento, setObservacaoFechamento] = useState(comanda.observacaoFechamento ?? "");
  const [observacaoFechamentoDesconto, setObservacaoFechamentoDesconto] = useState("");
  const [edicoes, setEdicoes] = useState<Record<string, number>>({});
  useEffect(() => {
    setDesconto(comanda.desconto);
    setClienteNome(comanda.clienteNome ?? "");
    setClienteCelular(comanda.clienteCelular ?? "");
    setObservacaoFechamento(comanda.observacaoFechamento ?? "");
  }, [comanda.id, comanda.desconto, comanda.clienteNome, comanda.clienteCelular, comanda.observacaoFechamento]);

  const fechada = comanda.status === "fechada" || comanda.status === "cancelada";
  const editavel = !fechada && !somenteLeitura;
  const t = comanda.totais;
  const descontoIntegral = t.total <= 0.001 && t.desconto > 0 && t.pago <= 0.001;

  const ajustar = useMutation({
    mutationFn: (a: { cobrarTaxaServico?: boolean; desconto?: number }) => ajustarComanda(comanda.id, a),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["comandas-caixa"] }),
        qc.invalidateQueries({ queryKey: ["comandas-atendimento"] }),
        qc.invalidateQueries({ queryKey: ["comandas-ativas"] }),
        qc.invalidateQueries({ queryKey: ["historico"] }),
      ]);
      toast.success("Comanda atualizada");
    },
    onError: (e) => toast.error(mensagemErro(e)),
  });
  const cancelarM = useMutation({
    mutationFn: () => cancelarComanda(comanda.id, usuario.id),
    onSuccess: () => {
      toast.success("Comanda cancelada");
      setCancelar(false);
    },
    onError: (e) => toast.error(mensagemErro(e)),
  });
  const fecharDescontoM = useMutation({
    mutationFn: () => fecharComandaComDescontoTotal(comanda.id, observacaoFechamentoDesconto),
    onSuccess: async () => {
      setFecharDesconto(false);
      await Promise.all([qc.invalidateQueries({ queryKey: ["comandas-caixa"] }), qc.invalidateQueries({ queryKey: ["comandas-atendimento"] }), qc.invalidateQueries({ queryKey: ["historico"] })]);
      toast.success(`Comanda ${comanda.numero} fechada com desconto integral`);
    },
    onError: (e) => toast.error(mensagemErro(e)),
  });

  const atualizarItem = useMutation({
    mutationFn: ({ pedidoId, itemId, quantidade }: { pedidoId: string; itemId: string; quantidade: number }) => editarQuantidadeItem(pedidoId, itemId, quantidade),
    onSuccess: async () => {
      setEdicoes({});
      await Promise.all([qc.invalidateQueries({ queryKey: ["comandas-caixa"] }), qc.invalidateQueries({ queryKey: ["comandas-ativas"] }), qc.invalidateQueries({ queryKey: ["comandas-atendimento"] }), qc.invalidateQueries({ queryKey: ["historico"] })]);
      toast.success("Quantidade atualizada");
    },
    onError: (e) => toast.error(mensagemErro(e)),
  });
  const removerItem = useMutation({
    mutationFn: ({ pedidoId, itemId }: { pedidoId: string; itemId: string }) => cancelarItem(pedidoId, itemId),
    onSuccess: async () => {
      await Promise.all([qc.invalidateQueries({ queryKey: ["comandas-caixa"] }), qc.invalidateQueries({ queryKey: ["comandas-ativas"] }), qc.invalidateQueries({ queryKey: ["comandas-atendimento"] }), qc.invalidateQueries({ queryKey: ["historico"] })]);
      toast.success("Item cancelado; o estoque foi atualizado");
    },
    onError: (e) => toast.error(mensagemErro(e)),
  });
  const retomar = useMutation({
    mutationFn: () => reabrirComanda(comanda.id),
    onSuccess: async () => {
      await Promise.all([qc.invalidateQueries({ queryKey: ["comandas-caixa"] }), qc.invalidateQueries({ queryKey: ["comandas-atendimento"] })]);
      router.push(`/garcom/comanda/${comanda.numero}/pedido`);
    },
    onError: (e) => toast.error(mensagemErro(e)),
  });
  const itens = comanda.pedidos.flatMap((p) => p.itens.map((i) => ({ ...i, pedidoId: p.id })));
  const historicoAlterado = clienteNome !== (comanda.clienteNome ?? "") || clienteCelular !== (comanda.clienteCelular ?? "") || observacaoFechamento !== (comanda.observacaoFechamento ?? "");
  const salvarDadosHistorico = useMutation({
    mutationFn: () => editarDadosHistoricoComanda(comanda.id, clienteNome, clienteCelular, observacaoFechamento),
    onSuccess: async () => {
      await Promise.all([qc.invalidateQueries({ queryKey: ["historico"] }), qc.invalidateQueries({ queryKey: ["comandas-caixa"] })]);
      toast.success("Dados do histórico atualizados");
    },
    onError: (e) => toast.error(mensagemErro(e)),
  });

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center gap-3 border-b border-line p-4 lg:px-6">
        <span className="font-display text-5xl leading-none text-gold">{comanda.numero}</span>
        <div>
          <p className="font-display text-2xl leading-none">Comanda {comanda.numero}{comanda.clienteNome ? ` · ${comanda.clienteNome}` : ""}</p>
          <p className="text-xs text-muted">
            Aberta {formatHora(comanda.abertaEm)}
            {comanda.fechadaEm && ` · fechada ${formatHora(comanda.fechadaEm)}`}
          </p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Button size="sm" variant="secondary" onClick={() => setImprimir((n) => n + 1)}>
            <Printer className="h-4 w-4" /> <span className="hidden sm:inline">Imprimir</span>
          </Button>
          <StatusBadge tipo="comanda" status={comanda.status} />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 lg:px-6">
        {/* itens */}
        <ul className="space-y-2 xl:hidden">
          {itens.map((i) => (
            <li key={i.id} className={cn("rounded-lg border border-line bg-surface p-3", i.status === "cancelado" && "opacity-60")}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className={cn("break-words text-sm font-semibold", i.status === "cancelado" && "text-subtle line-through")}>{i.nome}</p>
                  {i.divisao && <p className="mt-1 text-xs font-medium text-gold">Parte {i.divisao.parte} de {i.divisao.partes} · divisão da comanda {i.divisao.comandaOrigemNumero}</p>}
                  {i.adicionais.length > 0 && <p className="mt-0.5 break-words text-xs text-muted">+ {i.adicionais.map((a) => `${a.nome} (${formatBRL(a.preco)})`).join(", ")}</p>}
                </div>
                <b className="shrink-0 text-right tabular-nums">{formatBRL(totalItem(i))}</b>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                <span className="font-semibold tabular-nums">{i.unidade?.toLowerCase() === "kg" ? `${Number(i.quantidade).toLocaleString("pt-BR", { minimumFractionDigits: 3 })} kg` : `${i.quantidade}×`}</span>
                <span>{formatBRL(i.precoUnitario)}{i.unidade?.toLowerCase() === "kg" ? "/kg" : ""} cada</span>
                {i.status === "cancelado" && <span className="font-semibold text-danger-fg">Cancelado</span>}
              </div>
              {editavel && i.status !== "cancelado" && !i.divisao && <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2">
                <input aria-label={`Editar quantidade de ${i.nome}`} type="number" min="0.001" max="50" step={i.unidade?.toLowerCase() === "kg" ? "0.001" : "1"}
                  value={edicoes[i.id] ?? i.quantidade} onChange={(e) => setEdicoes((x) => ({ ...x, [i.id]: Number(e.target.value) }))}
                  className="h-11 min-w-0 w-full rounded-lg border border-line bg-surface px-2 text-right tabular-nums" />
                <Button className="h-11 min-w-11" size="sm" variant="secondary" aria-label={`Salvar quantidade de ${i.nome}`} disabled={atualizarItem.isPending || edicoes[i.id] === undefined || edicoes[i.id] === i.quantidade}
                  onClick={() => atualizarItem.mutate({ pedidoId: i.pedidoId, itemId: i.id, quantidade: edicoes[i.id] })}><Save className="h-4 w-4" /></Button>
                {i.status !== "entregue" && <Button className="h-11 min-w-11" size="sm" variant="ghost" aria-label={`Cancelar ${i.nome}`} disabled={removerItem.isPending}
                  onClick={() => setItemParaCancelar({ pedidoId: i.pedidoId, itemId: i.id, nome: i.nome })}><Ban className="h-4 w-4" /></Button>}
              </div>}
            </li>
          ))}
        </ul>
        <table className="hidden w-full text-sm xl:table">
          <caption className="sr-only">Itens da comanda</caption>
          <thead>
            <tr className="text-left text-xs uppercase tracking-wider text-subtle">
              <th className="pb-2 font-medium">Qtd</th>
              <th className="pb-2 font-medium">Item</th>
              <th className="pb-2 text-right font-medium">Unit.</th>
              <th className="pb-2 text-right font-medium">Total</th>
              {editavel && <th className="pb-2 text-right font-medium">Ajustar</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {itens.map((i) => (
              <tr key={i.id} className={cn(i.status === "cancelado" && "text-subtle line-through")}>
                <td className="py-2 pr-2 font-semibold tabular-nums">{i.unidade?.toLowerCase() === "kg" ? `${Number(i.quantidade).toLocaleString("pt-BR", { minimumFractionDigits: 3 })} kg` : `${i.quantidade}×`}</td>
                <td className="py-2">
                  {i.nome}
                  {i.divisao && <span className="ml-2 text-xs font-medium text-gold">Parte {i.divisao.parte} de {i.divisao.partes} · comanda {i.divisao.comandaOrigemNumero}</span>}
                  {i.adicionais.length > 0 && <span className="block text-xs text-muted">+ {i.adicionais.map((a) => `${a.nome} (${formatBRL(a.preco)})`).join(", ")}</span>}
                </td>
                <td className="py-2 text-right tabular-nums text-muted">{formatBRL(i.precoUnitario)}{i.unidade?.toLowerCase() === "kg" ? "/kg" : ""}</td>
                <td className="py-2 text-right tabular-nums">{formatBRL(totalItem(i))}</td>
                {editavel && <td className="py-2 pl-2 text-right">
                  {i.status !== "cancelado" && !i.divisao && <div className="flex justify-end gap-1">
                    <input aria-label={`Editar quantidade de ${i.nome}`} type="number" min="0.001" max="50" step={i.unidade?.toLowerCase() === "kg" ? "0.001" : "1"}
                      value={edicoes[i.id] ?? i.quantidade} onChange={(e) => setEdicoes((x) => ({ ...x, [i.id]: Number(e.target.value) }))}
                      className="h-9 w-20 rounded-lg border border-line bg-surface px-2 text-right tabular-nums" />
                    <Button size="sm" variant="secondary" aria-label="Salvar quantidade" disabled={atualizarItem.isPending || edicoes[i.id] === undefined || edicoes[i.id] === i.quantidade}
                      onClick={() => atualizarItem.mutate({ pedidoId: i.pedidoId, itemId: i.id, quantidade: edicoes[i.id] })}><Save className="h-4 w-4" /></Button>
                    {i.status !== "entregue" && <Button size="sm" variant="ghost" aria-label="Cancelar item" disabled={removerItem.isPending}
                      onClick={() => setItemParaCancelar({ pedidoId: i.pedidoId, itemId: i.id, nome: i.nome })}><Ban className="h-4 w-4" /></Button>}
                  </div>}
                </td>}
              </tr>
            ))}
          </tbody>
        </table>
        {itens.length === 0 && <p className="py-6 text-center text-sm text-subtle">Nenhum item lançado.</p>}

        {edicaoHistorico && fechada && <section className="mt-6 space-y-3 rounded-card border border-line bg-bg-soft p-4">
          <div>
            <h3 className="text-sm font-semibold">Cliente e observações</h3>
            <p className="text-xs text-subtle">Itens, pagamentos e desconto ficam preservados após o fechamento.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nome do cliente" htmlFor="hist-cliente"><Input id="hist-cliente" maxLength={100} value={clienteNome} onChange={(e) => setClienteNome(e.target.value)} /></Field>
            <Field label="Celular" htmlFor="hist-celular"><Input id="hist-celular" inputMode="tel" maxLength={18} value={clienteCelular} onChange={(e) => setClienteCelular(e.target.value)} /></Field>
          </div>
          <Field label="Observação do fechamento" htmlFor="hist-observacao">
            <Textarea id="hist-observacao" rows={3} maxLength={500} value={observacaoFechamento} onChange={(e) => setObservacaoFechamento(e.target.value)} placeholder="Observações sobre o fechamento desta comanda" />
          </Field>
          <div className="flex justify-end"><Button variant="secondary" disabled={!historicoAlterado || salvarDadosHistorico.isPending} loading={salvarDadosHistorico.isPending} onClick={() => salvarDadosHistorico.mutate()}><Save className="h-4 w-4" />Salvar dados</Button></div>
        </section>}

        {/* ajustes + totais */}
        <div className="mt-6 grid gap-4 xl:grid-cols-2">
          <div className="space-y-3 rounded-card border border-line bg-bg-soft p-4">
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="taxa" className="text-sm">
                Taxa de serviço ({taxaPercent}%)
                <span className="block text-xs text-subtle">Opcional para o cliente</span>
              </label>
              <Switch
                id="taxa"
                checked={comanda.cobrarTaxaServico}
                disabled={!editavel || ajustar.isPending}
                onChange={(v) => ajustar.mutate({ cobrarTaxaServico: v })}
              />
            </div>
            <div>
              <label htmlFor="desc" className="mb-1.5 block text-sm">Desconto</label>
              <div className="flex gap-2">
                <MoneyInput id="desc" value={desconto} onChange={setDesconto} disabled={!editavel} className="flex-1" />
                <Button
                  variant="secondary"
                  disabled={!editavel || desconto === comanda.desconto}
                  loading={ajustar.isPending}
                  onClick={() => ajustar.mutate({ desconto }, { onSuccess: () => toast.success("Desconto aplicado") })}
                >
                  Aplicar
                </Button>
              </div>
            </div>
          </div>

          <dl className="space-y-1.5 rounded-card border border-line bg-bg-soft p-4 text-sm">
            <Row l="Subtotal" v={t.subtotal} />
            <Row l={`Serviço ${comanda.cobrarTaxaServico ? `(${taxaPercent}%)` : "(não cobrado)"}`} v={t.taxaServico} />
            {t.desconto > 0 && <Row l="Desconto" v={-t.desconto} />}
            <div className="flex items-baseline justify-between border-t border-line pt-2">
              <dt className="font-semibold">Total</dt>
              <dd className="font-display text-3xl">{formatBRL(t.total)}</dd>
            </div>
            <Row l="Pago" v={t.pago} className="text-ok" />
            <div className="flex items-baseline justify-between">
              <dt className="font-semibold">Restante</dt>
              <dd className={cn("font-display text-3xl", t.restante > 0 ? "text-gold" : "text-ok")}>{formatBRL(t.restante)}</dd>
            </div>
          </dl>
        </div>

        {/* pagamentos */}
        <h3 className="mb-2 mt-6 text-xs font-semibold uppercase tracking-wider text-subtle">Pagamentos</h3>
        {comanda.pagamentos.length === 0 ? (
          <p className="rounded-card border border-dashed border-line p-4 text-center text-sm text-subtle">Nenhum pagamento registrado.</p>
        ) : (
          <ul className="divide-y divide-line rounded-card border border-line">
            {comanda.pagamentos.map((p) => (
              <li key={p.id} className={cn("flex items-center gap-3 px-3 py-2.5", p.estornado && "opacity-60")}>
                <Banknote className="h-4 w-4 text-muted" />
                <div className="min-w-0 flex-1 text-sm">
                  <span className={cn("font-medium", p.estornado && "line-through")}>{FORMA_LABEL[p.forma]}</span>
                  <span className="ml-2 text-xs text-subtle">{formatHora(p.criadoEm)}</span>
                  {p.troco ? <span className="ml-2 text-xs text-muted">troco {formatBRL(p.troco)}</span> : null}
                  {p.estornado && <span className="block text-xs text-danger-fg">Estornado: {p.motivoEstorno}</span>}
                </div>
                {p.estornado && <Badge tom="red">Estornado</Badge>}
                <span className="tabular-nums">{formatBRL(p.valor)}</span>
                {!p.estornado && !somenteLeitura && caixaAberto && (
                  <button
                    onClick={() => setEstornar(p)}
                    aria-label="Estornar pagamento"
                    className="grid h-8 w-8 place-items-center rounded-md text-subtle hover:bg-surface-2 hover:text-danger-fg"
                  >
                    <Undo2 className="h-4 w-4" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {editavel && (
        <div className="flex gap-2 border-t border-line p-4 lg:px-6">
          {comanda.status === "aberta" ? <Link href={`/garcom/comanda/${comanda.numero}/pedido`} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] border border-line px-3 text-sm font-semibold hover:bg-surface"><Pencil className="h-4 w-4" />Adicionar item</Link> : <Button variant="secondary" disabled={retomar.isPending} loading={retomar.isPending} onClick={() => retomar.mutate()}><Pencil className="h-4 w-4" />Adicionar item</Button>}
          {comanda.pagamentos.every((p) => p.estornado) && (
            <Button variant="ghost" onClick={() => setCancelar(true)} aria-label="Cancelar comanda">
              <Ban className="h-4 w-4" /> <span className="hidden sm:inline">Cancelar</span>
            </Button>
          )}
          {descontoIntegral ? (
            <Button size="lg" block disabled={!caixaAberto} onClick={() => setFecharDesconto(true)}>
              {caixaAberto ? "Fechar comanda · desconto integral" : "Abra o caixa para fechar a comanda"}
            </Button>
          ) : (
            <Button size="lg" block disabled={!caixaAberto || t.restante <= 0} onClick={() => setPagar(true)}>
              {caixaAberto ? `Registrar pagamento · ${formatBRL(t.restante)}` : "Abra o caixa para receber"}
            </Button>
          )}
        </div>
      )}

      <PagamentoDialog comanda={comanda} open={pagar} onClose={() => setPagar(false)} />
      <Dialog
        open={fecharDesconto}
        onClose={() => setFecharDesconto(false)}
        titulo={`Fechar comanda ${comanda.numero} com desconto?`}
        descricao="O desconto cobriu o total. A comanda será encerrada sem criar um pagamento de R$ 0,00."
        rodape={<div className="flex justify-end gap-2"><Button variant="secondary" disabled={fecharDescontoM.isPending} onClick={() => setFecharDesconto(false)}>Voltar</Button><Button loading={fecharDescontoM.isPending} onClick={() => fecharDescontoM.mutate()}>Confirmar fechamento</Button></div>}
      >
        <Field label="Observação do fechamento" htmlFor="fechamento-desconto">
          <Textarea id="fechamento-desconto" rows={3} maxLength={500} value={observacaoFechamentoDesconto} onChange={(e) => setObservacaoFechamentoDesconto(e.target.value)} placeholder="Ex.: cortesia autorizada pelo gerente" />
        </Field>
      </Dialog>
      <EstornoDialog pagamento={estornar} onClose={() => setEstornar(null)} />
      {imprimir > 0 && <iframe
        key={imprimir}
        title={`Imprimir resumo da comanda ${comanda.numero}`}
        src={`/imprimir/resumo-comanda/${comanda.numero}?solicitar-impressao=${imprimir}`}
        className="fixed left-[-10000px] top-0 h-px w-px border-0"
        aria-hidden="true"
      />}
      <ConfirmDialog
        open={cancelar}
        onClose={() => setCancelar(false)}
        onConfirm={() => cancelarM.mutate()}
        loading={cancelarM.isPending}
        perigo
        titulo={`Cancelar comanda da mesa ${comanda.numero}?`}
        descricao="A comanda não entra no faturamento. Use só para comandas abertas por engano."
        confirmar="Cancelar comanda"
      />
      <ConfirmDialog
        open={!!itemParaCancelar}
        onClose={() => setItemParaCancelar(null)}
        onConfirm={() => itemParaCancelar && removerItem.mutate(itemParaCancelar, { onSuccess: () => setItemParaCancelar(null) })}
        loading={removerItem.isPending}
        perigo
        titulo={`Cancelar ${itemParaCancelar?.nome ?? "item"}?`}
        descricao="O item será retirado da conta e, se controlar estoque, a quantidade voltará ao saldo."
        confirmar="Cancelar item"
      />
    </div>
  );
}

function Row({ l, v, className }: { l: string; v: number; className?: string }) {
  return (
    <div className={cn("flex justify-between text-muted", className)}>
      <dt>{l}</dt>
      <dd className="tabular-nums">{formatBRL(v)}</dd>
    </div>
  );
}
