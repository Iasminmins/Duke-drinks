"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, BellOff, CheckCheck, Copy, MessageCircle, MoreVertical, Pencil, Phone, Plus, Printer, QrCode, Receipt, RotateCcw, Save, Trash2, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { SkeletonLista } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { Switch } from "@/components/ui/switch";
import { ClienteDialog } from "@/components/garcom/cliente-dialog";
import { PagamentoDialog } from "@/components/caixa/pagamento-dialog";
import { MoneyInput } from "@/components/ui/money-input";
import { ComandaQR, useUrlComanda } from "@/components/comanda-qr";
import { listarComandasAtivas } from "@/services/mesas.service";
import { getEstabelecimento } from "@/services/config.service";
import { ajustarComanda, atenderChamado, atualizarCliente, cancelarComanda, dividirItemComanda, getComanda, pedirConta, reabrirComanda, removerDivisaoItemComanda } from "@/services/comandas.service";
import { cancelarItem, editarQuantidadeItem, marcarEntregue } from "@/services/pedidos.service";
import { caixaEstaAberto } from "@/services/caixa.service";
import { useSession } from "@/stores/session";
import { formatBRL, formatarCelular, formatHora, tempoDesde } from "@/lib/format";
import { totalItem } from "@/lib/calc";
import { mensagemErro } from "@/lib/errors";

export default function ComandaDetalhe() {
  const { numero } = useParams<{ numero: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const usuario = useSession((s) => s.usuario)!;
  const ativasQ = useQuery({ queryKey: ["comandas-ativas"], queryFn: listarComandasAtivas });
  const estQ = useQuery({ queryKey: ["estabelecimento"], queryFn: getEstabelecimento });
  const podeCobrarNaMesa = usuario.papel === "garcom" && estQ.data?.garcomPodeReceberPagamento === true;
  const caixaMesaQ = useQuery({ queryKey: ["caixa-operando"], queryFn: caixaEstaAberto, enabled: podeCobrarNaMesa });
  const cmd = ativasQ.data?.find((c) => c.numero === Number(numero));
  const comandaId = cmd?.id;
  const comandaQ = useQuery({ queryKey: ["comanda", comandaId], queryFn: () => getComanda(comandaId!), enabled: !!comandaId });
  const url = useUrlComanda(cmd?.token ?? "");

  const [dialogo, setDialogo] = useState<null | "editar" | "qr">(null);
  const [cobrando, setCobrando] = useState(false);
  const [itemParaCancelar, setItemParaCancelar] = useState<{ p: string; i: string; nome: string; status: string } | null>(null);
  const [quantidades, setQuantidades] = useState<Record<string, number>>({});
  const [cancelandoComanda, setCancelandoComanda] = useState(false);
  const [dividir, setDividir] = useState<{ pedidoId: string; itemId: string; nome: string; valor: number } | null>(null);
  const [participantesRateio, setParticipantesRateio] = useState<string[]>([]);
  const [rateioPersonalizado, setRateioPersonalizado] = useState(false);
  const [valoresRateio, setValoresRateio] = useState<Record<string, number>>({});

  const erro = (e: unknown) => toast.error(mensagemErro(e));
  const editar = useMutation({
    mutationFn: (v: { nome: string; celular: string }) => atualizarCliente(comandaId!, v.nome, v.celular),
    onSuccess: () => {
      setDialogo(null);
      toast.success("Dados do cliente atualizados");
    },
    onError: erro,
  });
  const atender = useMutation({ mutationFn: () => atenderChamado(comandaId!), onSuccess: () => toast.success("Chamado atendido"), onError: erro });
  const entregar = useMutation({ mutationFn: marcarEntregue, onSuccess: () => toast.success("Marcado como entregue"), onError: erro });
  const reabrir = useMutation({ mutationFn: () => reabrirComanda(comandaId!), onSuccess: () => toast.success("Comanda reaberta para pedidos"), onError: erro });
  const pedirPagamento = useMutation({
    mutationFn: () => pedirConta(comandaId!),
    onSuccess: async () => {
      toast.success("Conta enviada para a fila do caixa. A comanda só fecha depois do pagamento.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["comandas-ativas"] }),
        queryClient.invalidateQueries({ queryKey: ["comanda", comandaId] }),
        queryClient.invalidateQueries({ queryKey: ["comandas-caixa"] }),
        queryClient.invalidateQueries({ queryKey: ["comandas-atendimento"] }),
      ]);
    },
    onError: erro,
  });
  const cancelar = useMutation({
    mutationFn: (v: { p: string; i: string }) => cancelarItem(v.p, v.i),
    onSuccess: () => {
      toast.success("Item cancelado");
      setItemParaCancelar(null);
    },
    onError: erro,
  });
  const editarQuantidade = useMutation({
    mutationFn: ({ pedidoId, itemId, quantidade }: { pedidoId: string; itemId: string; quantidade: number }) => editarQuantidadeItem(pedidoId, itemId, quantidade),
    onSuccess: async () => {
      setQuantidades({});
      await Promise.all([queryClient.invalidateQueries({ queryKey: ["comanda", comandaId] }), queryClient.invalidateQueries({ queryKey: ["comandas-ativas"] })]);
      toast.success("Quantidade atualizada");
    },
    onError: erro,
  });
  const ajustarTaxa = useMutation({
    mutationFn: (cobrarTaxaServico: boolean) => ajustarComanda(comandaId!, { cobrarTaxaServico }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["comanda", comandaId] }),
        queryClient.invalidateQueries({ queryKey: ["comandas-ativas"] }),
        queryClient.invalidateQueries({ queryKey: ["comandas-caixa"] }),
      ]);
      toast.success("Taxa de serviço atualizada");
    },
    onError: erro,
  });
  const cancelarCmd = useMutation({
    mutationFn: () => cancelarComanda(comandaId!, usuario.id),
    onSuccess: () => {
      toast.success("Comanda cancelada");
      setCancelandoComanda(false);
      router.push("/garcom");
    },
    onError: erro,
  });
  const ratearItem = useMutation({
    mutationFn: () => dividirItemComanda(dividir!.pedidoId, dividir!.itemId, participantesRateio, rateioPersonalizado
      ? participantesRateio.map((id) => ({ comandaId: id, valor: valoresRateio[id] ?? 0 }))
      : undefined),
    onSuccess: async () => {
      setDividir(null);
      await Promise.all(participantesRateio.flatMap((id) => [
        queryClient.invalidateQueries({ queryKey: ["comanda", id] }),
      ]).concat([
        queryClient.invalidateQueries({ queryKey: ["comandas-ativas"] }),
        queryClient.invalidateQueries({ queryKey: ["comandas-caixa"] }),
        queryClient.invalidateQueries({ queryKey: ["comandas-atendimento"] }),
      ]));
      toast.success("Item dividido entre as comandas");
    },
    onError: erro,
  });
  const desfazerRateio = useMutation({
    mutationFn: removerDivisaoItemComanda,
    onSuccess: async () => {
      await Promise.all([queryClient.invalidateQueries({ queryKey: ["comanda", comandaId] }), queryClient.invalidateQueries({ queryKey: ["comandas-ativas"] }), queryClient.invalidateQueries({ queryKey: ["comandas-caixa"] })]);
      toast.success("Divisão desfeita");
    },
    onError: erro,
  });

  if (ativasQ.isLoading) return <SkeletonLista />;
  if (!cmd) {
    return (
      <EmptyState
        titulo="Comanda não encontrada"
        descricao="Ela pode já ter sido paga ou cancelada."
        acao={<Button onClick={() => router.push("/garcom")}>Voltar</Button>}
      />
    );
  }

  const c = comandaQ.data;
  const pedidosComPronto = c?.pedidos.filter((p) => p.itens.some((i) => i.status === "pronto")) ?? [];

  async function copiarLink() {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copiado. Pode mandar por WhatsApp.");
    } catch {
      toast.error("Não consegui copiar. Mostre o QR na tela.");
    }
  }

  function enviarWhatsApp() {
    if (!cmd || !c || !url) return;
    const telefone = String(cmd.clienteCelular ?? "").replace(/\D/g, "");
    const destino = telefone ? (telefone.length > 11 && telefone.startsWith("55") ? telefone : `55${telefone}`) : "";
    const linkResumo = `${url}?view=comanda`;
    const itens = c.pedidos.flatMap((pedido) => pedido.itens).filter((item) => item.status !== "cancelado");
    const linhas = itens.map((item) => {
      const quantidade = item.unidade?.toLowerCase() === "kg"
        ? `${Number(item.quantidade).toLocaleString("pt-BR", { minimumFractionDigits: 3, maximumFractionDigits: 3 })} kg`
        : `${item.quantidade}x`;
      return `• ${quantidade} ${item.nome} — ${formatBRL(totalItem(item))}`;
    });
    const texto = [
      `Olá${cmd.clienteNome ? `, ${cmd.clienteNome}` : ""}! Resumo do consumo da comanda ${cmd.numero}:`,
      ...linhas,
      `Total da comanda: ${formatBRL(c.totais.total)}`,
      c.totais.pago > 0 ? `Pago: ${formatBRL(c.totais.pago)} · Falta: ${formatBRL(c.totais.restante)}` : "",
      `Acompanhe o total atualizado por este link: ${linkResumo}`,
    ].filter(Boolean).join("\n");
    window.open(`https://wa.me/${destino}?text=${encodeURIComponent(texto)}`, "_blank", "noopener,noreferrer");
  }

  const podeAbrirCaixa = usuario.papel === "admin" || usuario.papel === "caixa";
  const comandasDaMesa = (ativasQ.data ?? []).filter((cm) => cm.mesaId === cmd.mesaId && cm.status === "aberta");
  const centavosItem = dividir ? Math.round(dividir.valor * 100) : 0;
  const valoresIguais = participantesRateio.map((_, index) => (centavosItem ? (Math.floor(centavosItem / participantesRateio.length) + (index < centavosItem % participantesRateio.length ? 1 : 0)) / 100 : 0));
  const somaRateio = participantesRateio.reduce((total, id, index) => total + Math.round((rateioPersonalizado ? valoresRateio[id] ?? 0 : valoresIguais[index] ?? 0) * 100), 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Link href="/garcom" aria-label="Voltar para comandas" className="grid h-11 w-11 place-items-center rounded-full border border-line">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div className="min-w-0">
          <h1 className="font-display text-4xl leading-none">Comanda {cmd.numero}</h1>
          <p className="truncate text-sm text-muted">
            Aberta {formatHora(cmd.abertaEm)} · há {tempoDesde(cmd.abertaEm)}
            {cmd.mesaNumero ? ` · Mesa ${cmd.mesaNumero}` : ""}
          </p>
        </div>
        <div className="ml-auto"><StatusBadge tipo="comanda" status={cmd.status} /></div>
      </div>

      <Card className="space-y-3 p-4">
        <div className="flex items-center gap-3 text-sm">
          <div className="min-w-0 flex-1 space-y-0.5">
            <p className="flex items-center gap-2">
              <User className="h-4 w-4 shrink-0 text-muted" />
              {cmd.clienteNome ? <b className="truncate">{cmd.clienteNome}</b> : <span className="text-subtle">Sem nome. Toque em Editar para completar.</span>}
            </p>
            <p className="flex items-center gap-2 text-muted">
              <Phone className="h-4 w-4 shrink-0" />
              {cmd.clienteCelular ? formatarCelular(cmd.clienteCelular) : <span className="text-subtle">Sem celular</span>}
            </p>
          </div>
          <Button size="sm" variant="secondary" onClick={() => setDialogo("editar")}>
            <Pencil className="h-4 w-4" /> Editar
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-2 border-t border-line pt-3 sm:grid-cols-4">
          <Button size="sm" variant="secondary" onClick={() => setDialogo("qr")}>
            <QrCode className="h-4 w-4" /> Mostrar QR
          </Button>
          <Button size="sm" variant="secondary" onClick={copiarLink} disabled={!url}>
            <Copy className="h-4 w-4" /> Copiar link
          </Button>
          <Button size="sm" variant="secondary" onClick={enviarWhatsApp} disabled={!c}>
            <MessageCircle className="h-4 w-4" /> Enviar resumo
          </Button>
          <Button size="sm" variant="secondary" onClick={() => window.open(`/imprimir/resumo-comanda/${cmd.numero}`, "_blank")}>
            <Printer className="h-4 w-4" /> Imprimir resumo
          </Button>
        </div>
      </Card>

      {cmd.chamandoGarcom && (
        <div className="flex items-center gap-3 rounded-card border border-red bg-red-soft p-3">
          <span className="flex-1 text-sm font-semibold">Cliente está chamando</span>
          <Button size="sm" variant="danger" loading={atender.isPending} onClick={() => atender.mutate()}>
            <BellOff className="h-4 w-4" /> Atendido
          </Button>
        </div>
      )}

      {cmd.status === "aguardando_pagamento" && (
        <div className="flex flex-wrap items-center gap-2 rounded-card border border-gold bg-gold-soft p-3">
          <span className="min-w-0 flex-1 basis-full text-sm sm:basis-auto"><b>Conta solicitada.</b> {podeCobrarNaMesa ? "Você pode receber aqui ou chamar o caixa." : "Pagamento no caixa."}</span>
          {podeCobrarNaMesa && <Button size="sm" className="min-h-10 min-w-0 flex-1 sm:flex-initial" disabled={!c || !caixaMesaQ.data} onClick={() => setCobrando(true)}><Receipt className="h-4 w-4" />{caixaMesaQ.data ? "Cobrar na mesa" : caixaMesaQ.isLoading ? "Verificando caixa…" : "Caixa fechado"}</Button>}
          {podeAbrirCaixa && <Link href={`/caixa?comanda=${cmd.id}`} className="inline-flex min-h-10 min-w-0 flex-1 items-center justify-center gap-2 rounded-[10px] bg-gold px-2 text-center text-xs font-semibold text-bg sm:flex-initial sm:px-3 sm:text-sm"><Receipt className="h-4 w-4 shrink-0" /> Receber no caixa</Link>}
          <Button size="sm" variant="secondary" className="min-h-10 min-w-0 flex-1 sm:flex-initial" loading={reabrir.isPending} onClick={() => reabrir.mutate()}>
            <RotateCcw className="h-4 w-4" /> Reabrir
          </Button>
        </div>
      )}

      {pedidosComPronto.map((p) => (
        <div key={p.id} className="flex flex-wrap items-center gap-2 rounded-card border border-ok bg-ok-soft p-3">
          <CheckCheck className="h-5 w-5 shrink-0 text-ok" />
          <span className="min-w-0 flex-1 text-sm">
            <b>Pronto para servir:</b>{" "}
            {p.itens.filter((i) => i.status === "pronto").map((i) => `${i.quantidade}× ${i.nome}`).join(", ")}
          </span>
          <Button size="sm" variant="success" className="ml-auto min-h-10" onClick={() => entregar.mutate(p.id)}>Entregue</Button>
        </div>
      ))}

      <div className="grid grid-cols-1 gap-2">
        <Button size="lg" disabled={cmd.status !== "aberta"} onClick={() => router.push(`/garcom/comanda/${cmd.numero}/pedido`)}>
          <Plus className="h-5 w-5" /> Lançar pedido{cmd.clienteNome ? ` · ${cmd.clienteNome}` : ""}
        </Button>
      </div>

      {cmd.status === "aberta" && <div className="grid gap-2 sm:grid-cols-2">
        {cmd.status === "aberta" && <Button variant="secondary" loading={pedirPagamento.isPending} onClick={() => pedirPagamento.mutate()}>
          <Receipt className="h-4 w-4" /> Pedir a conta
        </Button>}
        {podeCobrarNaMesa && <Button disabled={!c || !caixaMesaQ.data} onClick={() => setCobrando(true)}><Receipt className="h-4 w-4" />{caixaMesaQ.data ? "Cobrar na mesa" : caixaMesaQ.isLoading ? "Verificando caixa…" : "Caixa fechado"}</Button>}
        {podeAbrirCaixa && <Link href={`/caixa?comanda=${cmd.id}`} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] bg-gold px-4 text-sm font-semibold text-bg hover:bg-gold-600">
          <Receipt className="h-4 w-4" /> Levar ao caixa para receber
        </Link>}
      </div>}

      <Card>
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="font-display text-2xl">Comanda{cmd.clienteNome ? ` de ${cmd.clienteNome}` : ""}</h2>
          {c && <span className="font-display text-2xl text-gold">{formatBRL(c.totais.total)}</span>}
        </div>
        {c && cmd.status !== "fechada" && cmd.status !== "cancelada" && <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
          <div className="text-sm">
            <p className="font-medium">Cobrar taxa de serviço ({estQ.data?.taxaServicoPadrao ?? 10}%)</p>
            <p className="text-xs text-subtle">{c.cobrarTaxaServico ? `Inclui ${formatBRL(c.totais.taxaServico)} no total` : "Taxa retirada desta comanda"}</p>
          </div>
          <Switch
            label="Cobrar taxa de serviço"
            checked={c.cobrarTaxaServico}
            disabled={ajustarTaxa.isPending}
            onChange={(valor) => ajustarTaxa.mutate(valor)}
          />
        </div>}
        {comandaQ.isLoading && <div className="p-4"><SkeletonLista linhas={3} /></div>}
        {c && c.pedidos.length === 0 && <p className="p-6 text-center text-sm text-subtle">Nenhum pedido ainda.</p>}
        {c?.pedidos.map((p) => (
          <div key={p.id} className="border-b border-line last:border-0">
            <p className="flex items-center gap-2 bg-bg-soft px-4 py-1.5 text-xs text-subtle">
              {p.divisaoDeComandaOrigemNumero ? `Divisão da comanda ${p.divisaoDeComandaOrigemNumero}` : `Pedido #${p.numero} · ${formatHora(p.criadoEm)} · ${p.origem === "cliente" ? "pelo QR" : p.origem === "delivery" ? "Delivery" : "pelo garçom"}`}
            </p>
            <ul className="divide-y divide-line">
              {p.itens.map((i) => (
                <li key={i.id} className="flex items-start gap-3 px-4 py-3">
                  <span className="mt-0.5 min-w-7 shrink-0 text-sm font-bold tabular-nums">{i.unidade?.toLowerCase() === "kg" ? `${Number(i.quantidade).toLocaleString("pt-BR", { minimumFractionDigits: 3 })} kg` : `${i.quantidade}×`}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <p className={i.status === "cancelado" ? "text-sm text-subtle line-through" : "text-sm font-medium"}>{i.nome}</p>
                      <span className="shrink-0 text-sm tabular-nums text-muted">{formatBRL(totalItem(i))}</span>
                    </div>
                    {i.adicionais.length > 0 && <p className="text-xs text-muted">+ {i.adicionais.map((a) => a.nome).join(", ")}</p>}
                    {i.observacao && <p className="text-xs text-gold">“{i.observacao}”</p>}
                    {i.divisao && <p className="mt-1 text-xs font-medium text-gold">Parte {i.divisao.parte} de {i.divisao.partes} · divisão da comanda {i.divisao.comandaOrigemNumero}</p>}
                    <div className="mt-1.5"><StatusBadge tipo="pedido" status={i.status} /></div>
                    {cmd.status === "aberta" && i.status !== "cancelado" && !i.divisao && <div className="mt-2 flex items-center gap-2">
                      <input aria-label={`Editar quantidade de ${i.nome}`} type="number" min={i.unidade?.toLowerCase() === "kg" ? 0.001 : 1} max="50" step={i.unidade?.toLowerCase() === "kg" ? 0.001 : 1}
                        value={quantidades[i.id] ?? i.quantidade} onChange={(e) => setQuantidades((atual) => ({ ...atual, [i.id]: Number(e.target.value) }))}
                        className="h-9 w-24 rounded-md border border-line bg-surface px-2 text-right text-sm tabular-nums" />
                      <Button size="sm" variant="secondary" aria-label={`Salvar quantidade de ${i.nome}`} disabled={editarQuantidade.isPending || quantidades[i.id] === undefined || quantidades[i.id] === i.quantidade}
                        onClick={() => editarQuantidade.mutate({ pedidoId: p.id, itemId: i.id, quantidade: quantidades[i.id] })}><Save className="h-4 w-4" /> Salvar</Button>
                    </div>}
                  </div>
                  {cmd.status === "aberta" && i.status !== "cancelado" && i.divisao?.origem && <button aria-label="Desfazer divisão do item" className="grid h-9 shrink-0 place-items-center rounded-md border border-line px-2 text-xs text-muted hover:text-cream" disabled={desfazerRateio.isPending} onClick={() => desfazerRateio.mutate(i.id)}><RotateCcw className="h-4 w-4" /></button>}
                  {cmd.status === "aberta" && i.status !== "cancelado" && !i.divisao && cmd.mesaId && <button aria-label={`Dividir ${i.nome}`} title="Mais opções · dividir item" className="flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-line px-2.5 text-xs text-muted hover:text-cream" onClick={() => { setDividir({ pedidoId: p.id, itemId: i.id, nome: i.nome, valor: totalItem(i) }); setParticipantesRateio([cmd.id]); setRateioPersonalizado(false); setValoresRateio({}); }}><MoreVertical className="h-4 w-4" /> Dividir item</button>}
                  {(i.status === "recebido" || i.status === "preparando" || i.status === "pronto") && (
                    !i.divisao &&
                    <button
                      aria-label={`Cancelar ${i.nome}`}
                      onClick={() => setItemParaCancelar({ p: p.id, i: i.id, nome: `${i.quantidade}× ${i.nome}`, status: i.status })}
                      className="flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-line px-2.5 text-xs text-muted hover:border-red hover:text-danger-fg"
                    >
                      <Trash2 className="h-4 w-4" /> Cancelar
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </Card>

      {c && cmd.status === "aberta" && c.pedidos.every((p) => p.itens.every((i) => i.status === "cancelado")) && (
        <Button variant="secondary" block onClick={() => setCancelandoComanda(true)}>
          <Trash2 className="h-4 w-4" /> Cancelar comanda (aberta por engano)
        </Button>
      )}

      <ClienteDialog
        open={dialogo === "editar"}
        onClose={() => setDialogo(null)}
        titulo="Dados do cliente"
        inicial={{ nome: cmd.clienteNome, celular: cmd.clienteCelular }}
        confirmar="Salvar"
        loading={editar.isPending}
        celularObrigatorio={estQ.data?.celularObrigatorioComanda ?? true}
        onSalvar={(nome, celular) => editar.mutate({ nome, celular })}
      />

      {c && <PagamentoDialog comanda={c} open={cobrando} onClose={() => setCobrando(false)} onComandaFechada={() => router.push("/garcom")} />}

      <Dialog
        open={dialogo === "qr"}
        onClose={() => setDialogo(null)}
        titulo={`Comanda ${cmd.numero}${cmd.clienteNome ? ` · ${cmd.clienteNome}` : ""}`}
        descricao="O cliente aponta a câmera do celular para o QR e já pode ver o cardápio e pedir."
        largura="sm"
      >
        <div className="flex flex-col items-center gap-4">
          <div className="rounded-card bg-white p-3">
            <ComandaQR token={cmd.token} numero={cmd.numero} tamanho={240} claro />
          </div>
          <p className="font-display text-5xl leading-none text-gold">{cmd.numero}</p>
        </div>
      </Dialog>

      <Dialog
        open={!!dividir}
        onClose={() => setDividir(null)}
        titulo="Dividir item entre comandas"
        descricao="Escolha as comandas abertas desta mesa. A comanda atual já participa da divisão."
        largura="lg"
        rodape={<div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><Button variant="secondary" onClick={() => setDividir(null)} disabled={ratearItem.isPending}>Voltar</Button><Button loading={ratearItem.isPending} disabled={participantesRateio.length < 2 || (rateioPersonalizado && somaRateio !== centavosItem)} onClick={() => ratearItem.mutate()}>Confirmar divisão</Button></div>}
      >
        {dividir && <div className="space-y-4">
          <div className="flex items-center justify-between rounded-lg bg-surface p-3 text-sm"><span>{dividir.nome}</span><b>{formatBRL(dividir.valor)}</b></div>
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-semibold">Comandas participantes</legend>
            {comandasDaMesa.map((cm) => {
              const marcada = participantesRateio.includes(cm.id);
              return <label key={cm.id} className="flex cursor-pointer items-center gap-3 rounded-lg border border-line p-3">
                <input type="checkbox" checked={marcada} disabled={cm.id === cmd.id || ratearItem.isPending} onChange={(e) => {
                  const novas = e.target.checked ? [...participantesRateio, cm.id] : participantesRateio.filter((id) => id !== cm.id);
                  const ordenadas = [cmd.id, ...novas.filter((id) => id !== cmd.id)];
                  setParticipantesRateio(ordenadas);
                  setValoresRateio((atual) => Object.fromEntries(ordenadas.map((id) => [id, atual[id] ?? dividir.valor / ordenadas.length])));
                }} className="h-4 w-4 accent-gold" />
                <span className="flex-1">Comanda {cm.numero}{cm.clienteNome ? ` · ${cm.clienteNome}` : ""}{cm.id === cmd.id ? " · item lançado aqui" : ""}</span>
                <b>{formatBRL(rateioPersonalizado ? valoresRateio[cm.id] ?? 0 : valoresIguais[participantesRateio.indexOf(cm.id)] ?? 0)}</b>
              </label>;
            })}
          </fieldset>
          {participantesRateio.length >= 2 && <div className="space-y-3 rounded-lg border border-line p-3">
            <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-sm font-semibold">Valores por comanda</p><p className="text-xs text-muted">A divisão igual ajusta os centavos automaticamente.</p></div><div className="flex gap-1 rounded-lg bg-surface p-1"><button type="button" className={`rounded-md px-3 py-1.5 text-xs ${!rateioPersonalizado ? "bg-gold text-bg" : "text-muted"}`} onClick={() => setRateioPersonalizado(false)}>Dividir igualmente</button><button type="button" className={`rounded-md px-3 py-1.5 text-xs ${rateioPersonalizado ? "bg-gold text-bg" : "text-muted"}`} onClick={() => setRateioPersonalizado(true)}>Personalizar</button></div></div>
            {rateioPersonalizado && participantesRateio.map((id, index) => { const cm = comandasDaMesa.find((x) => x.id === id); return <div key={id} className="flex items-center gap-3"><span className="flex-1 text-sm">Comanda {cm?.numero}</span><MoneyInput aria-label={`Valor da comanda ${cm?.numero}`} value={valoresRateio[id] ?? valoresIguais[index] ?? 0} onChange={(valor) => setValoresRateio((atual) => ({ ...atual, [id]: valor }))} className="w-36" /></div>; })}
            <div className="flex justify-between border-t border-line pt-2 text-sm"><span>Total distribuído</span><b className={somaRateio === centavosItem ? "text-ok" : "text-danger-fg"}>{formatBRL(somaRateio / 100)} / {formatBRL(dividir.valor)}</b></div>
          </div>}
          {comandasDaMesa.length < 2 && <p className="text-sm text-subtle">Não há outra comanda aberta nesta mesa.</p>}
        </div>}
      </Dialog>

      <ConfirmDialog
        open={!!itemParaCancelar}
        onClose={() => setItemParaCancelar(null)}
        onConfirm={() => itemParaCancelar && cancelar.mutate({ p: itemParaCancelar.p, i: itemParaCancelar.i })}
        loading={cancelar.isPending}
        perigo
        titulo="Cancelar este item?"
        descricao={
          itemParaCancelar
            ? `${itemParaCancelar.nome} sai da conta.` +
              (itemParaCancelar.status !== "recebido" ? " Ele já está em preparo ou pronto: avise a cozinha/bar." : "")
            : undefined
        }
        confirmar="Cancelar item"
      />
      <ConfirmDialog
        open={cancelandoComanda}
        onClose={() => setCancelandoComanda(false)}
        onConfirm={() => cancelarCmd.mutate()}
        loading={cancelarCmd.isPending}
        perigo
        titulo="Cancelar esta comanda?"
        descricao="A comanda é cancelada e o QR dela deixa de aceitar pedidos."
        confirmar="Cancelar comanda"
      />
    </div>
  );
}
