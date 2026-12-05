"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowRight, Check, Plus, Search, Truck, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { EmptyState, ErrorState } from "@/components/ui/empty-state";
import { SkeletonLista } from "@/components/ui/skeleton";
import { getCardapio } from "@/services/cardapio.service";
import { avancarEntrega, criarPedidoDelivery, listarClientesDelivery, listarDelivery, maisVendidosDelivery, type NovoItem } from "@/services/pedidos.service";
import { formatBRL, formatHora } from "@/lib/format";
import { mensagemErro } from "@/lib/errors";
import { useSession } from "@/stores/session";
import { round2 } from "@/lib/utils";
import { BuscaCliente } from "@/components/clientes/busca-cliente";
import { getEstabelecimento } from "@/services/config.service";

const ETAPAS = ["recebido", "preparando", "pronto", "saiu", "entregue"] as const;
const ETAPAS_LABEL: Record<string, string> = { recebido: "Recebido", preparando: "Preparando", pronto: "Pronto para sair", saiu: "Saiu para entrega", entregue: "Entregue" };
const hoje = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
const precoDelivery = (preco: number, precoDeliveryCadastrado?: number | null) => precoDeliveryCadastrado ?? preco;

export default function DeliveryPage() {
  const qc = useQueryClient();
  const papel = useSession((s) => s.usuario?.papel);
  const estQ = useQuery({ queryKey: ["estabelecimento"], queryFn: getEstabelecimento });
  const deliveryAtivo = !!estQ.data && estQ.data.modulos?.delivery === true;
  const cardapioQ = useQuery({ queryKey: ["cardapio-publico"], queryFn: getCardapio, enabled: deliveryAtivo });
  const deliveryQ = useQuery({ queryKey: ["delivery"], queryFn: listarDelivery, refetchInterval: 20_000, enabled: deliveryAtivo });
  const clientesQ = useQuery({ queryKey: ["clientes-delivery"], queryFn: listarClientesDelivery, enabled: deliveryAtivo });
  const [de, setDe] = useState(hoje());
  const [ate, setAte] = useState(hoje());
  const rankingQ = useQuery({ queryKey: ["delivery-mais-vendidos", de, ate], queryFn: () => maisVendidosDelivery(de || undefined, ate || undefined), enabled: deliveryAtivo && (papel === "admin" || papel === "caixa") });
  const [busca, setBusca] = useState("");
  const [novo, setNovo] = useState(false);
  const [nome, setNome] = useState("");
  const [celular, setCelular] = useState("");
  const [endereco, setEndereco] = useState("");
  const [observacao, setObservacao] = useState("");
  const [formaPagamento, setFormaPagamento] = useState<"dinheiro" | "pix" | "credito" | "debito">("pix");
  const [qtds, setQtds] = useState<Record<string, number>>({});
  const [pesoTexto, setPesoTexto] = useState<Record<string, string>>({});
  const [adicionaisSelecionados, setAdicionaisSelecionados] = useState<Record<string, string[]>>({});
  const disponiveis = (cardapioQ.data?.produtos ?? []).filter((p) => p.ativo && !p.esgotado);
  const itens: NovoItem[] = useMemo(() => disponiveis.filter((p) => (qtds[p.id] ?? 0) > 0).map((p) => ({ produtoId: p.id, quantidade: qtds[p.id], adicionaisIds: adicionaisSelecionados[p.id] ?? [] })), [disponiveis, qtds, adicionaisSelecionados]);
  const total = itens.reduce((s, i) => {
    const produto = disponiveis.find((p) => p.id === i.produtoId);
    const adicionais = (cardapioQ.data?.adicionais ?? []).filter((a) => i.adicionaisIds.includes(a.id)).reduce((n, a) => n + a.preco, 0);
    return round2(s + (produto ? round2((precoDelivery(produto.preco, produto.precoDelivery) + adicionais) * i.quantidade) : 0));
  }, 0);
  const criar = useMutation({
    mutationFn: () => criarPedidoDelivery({ clienteNome: nome, clienteCelular: celular, enderecoEntrega: endereco, observacao, formaPagamento, itens }),
    onSuccess: async (r) => {
      toast.success(formaPagamento === "pix" ? `Pedido #${r.numero} registrado e Pix recebido` : `Pedido #${r.numero} aguardando pagamento no cartão`);
      setNovo(false); setNome(""); setCelular(""); setEndereco(""); setObservacao(""); setQtds({}); setPesoTexto({}); setAdicionaisSelecionados({}); setFormaPagamento("pix");
      await Promise.all([qc.invalidateQueries({ queryKey: ["delivery"] }), qc.invalidateQueries({ queryKey: ["delivery-mais-vendidos"] }), qc.invalidateQueries({ queryKey: ["comandas-caixa"] }), qc.invalidateQueries({ queryKey: ["comandas-ativas"] }), qc.invalidateQueries({ queryKey: ["clientes-delivery"] })]);
    }, onError: (e) => toast.error(mensagemErro(e)),
  });
  const avancar = useMutation({ mutationFn: avancarEntrega, onSuccess: async () => { await qc.invalidateQueries({ queryKey: ["delivery"] }); }, onError: (e) => toast.error(mensagemErro(e)) });
  const pedidos = (deliveryQ.data ?? []).filter((p) => !busca || `${p.numero} ${p.clienteNome ?? ""} ${p.clienteCelular ?? ""}`.toLowerCase().includes(busca.toLowerCase()));

  if (estQ.isLoading) return <SkeletonLista />;
  if (estQ.isError) return <ErrorState onRetry={() => estQ.refetch()} />;
  if (!deliveryAtivo) return <div className="mx-auto max-w-xl pt-10"><EmptyState titulo="Delivery desativado" descricao="Um administrador pode ativar Delivery em Admin → Configurações → Recursos deste estabelecimento." /></div>;

  return <div className="space-y-6">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="font-display text-4xl">Delivery</h1><p className="mt-1 text-sm text-muted">Registre pedidos, acompanhe a entrega e veja os produtos mais vendidos neste canal.</p></div>
      <Button onClick={() => setNovo((v) => !v)}><Plus className="h-5 w-5" /> {novo ? "Fechar pedido" : "Novo pedido"}</Button>
    </div>

    {novo && <Card>
      <CardHeader><CardTitle>Novo pedido de delivery</CardTitle></CardHeader>
      <div className="grid gap-5 p-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            {clientesQ.data && clientesQ.data.length > 0 && <div className="sm:col-span-2"><BuscaCliente
              clientes={clientesQ.data}
              onSelecionar={(cliente) => {
                setNome(cliente.nome);
                setCelular(cliente.celular);
                setEndereco(cliente.endereco);
                setObservacao(cliente.observacao ?? "");
              }}
            /></div>}
            <Field label="Nome do cliente"><Input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome" /></Field>
            <Field label="Celular com DDD"><Input value={celular} onChange={(e) => {
              const v = e.target.value;
              setCelular(v);
              const cliente = (clientesQ.data ?? []).find((c) => c.celular === v.replace(/\D/g, ""));
              if (cliente) { setNome(cliente.nome); setEndereco(cliente.endereco); }
            }} inputMode="tel" placeholder="(24) 99999-8888" /><span className="mt-1 inline-flex items-center gap-1 text-xs text-subtle"><UserRound className="h-3.5 w-3.5" /> Cliente salvo é preenchido pelo celular</span></Field>
            <Field label="Endereço de entrega" className="sm:col-span-2"><Textarea value={endereco} onChange={(e) => setEndereco(e.target.value)} placeholder="Rua, número, bairro e complemento" /></Field>
            <Field label="Observação do pedido" className="sm:col-span-2"><Input value={observacao} onChange={(e) => setObservacao(e.target.value)} placeholder="Referência, ponto de entrega…" /></Field>
          </div>
          <div className="grid min-w-0 gap-2 sm:grid-cols-2">
            {disponiveis.map((p) => {
              const porPeso = p.unidade?.trim().toLowerCase() === "kg";
              const adicionais = (cardapioQ.data?.adicionais ?? []).filter((a) => p.adicionaisIds.includes(a.id));
              return <div key={p.id} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-lg border border-line p-3">
              <span className="min-w-0"><b className="block break-words text-sm">{p.nome}</b><span className="text-xs text-muted">{formatBRL(precoDelivery(p.preco, p.precoDelivery))}{porPeso ? "/kg" : ""}</span></span>
              {porPeso ? <Field label="Peso (kg)" className="w-32"><Input type="text" inputMode="decimal" placeholder="0,000" value={pesoTexto[p.id] ?? ""} onChange={(e) => {
                setPesoTexto((atual) => ({ ...atual, [p.id]: e.target.value }));
                const raw = e.target.value.replace(",", ".");
                const value = raw === "" ? 0 : Number(raw);
                setQtds((q) => ({ ...q, [p.id]: Number.isFinite(value) ? Math.max(0, Math.min(50, value)) : 0 }));
              }} /></Field> : <div className="flex items-center gap-2">
                <Button size="icon-sm" variant="secondary" aria-label={`Diminuir ${p.nome}`} onClick={() => setQtds((q) => ({ ...q, [p.id]: Math.max(0, (q[p.id] ?? 0) - 1) }))}>−</Button>
                <span className="w-5 text-center tabular-nums">{qtds[p.id] ?? 0}</span>
                <Button size="icon-sm" aria-label={`Adicionar ${p.nome}`} onClick={() => setQtds((q) => ({ ...q, [p.id]: Math.min(50, (q[p.id] ?? 0) + 1) }))}>+</Button>
              </div>}
              {adicionais.length > 0 && <div className="col-span-full min-w-0 border-t border-line pt-2">
                <p className="mb-1 text-xs text-muted">Adicionais</p>
                {adicionais.map((a) => <label key={a.id} className="mr-3 inline-flex max-w-full items-center gap-1.5 text-xs text-muted">
                  <input type="checkbox" checked={(adicionaisSelecionados[p.id] ?? []).includes(a.id)} onChange={(e) => setAdicionaisSelecionados((atual) => ({ ...atual, [p.id]: e.target.checked ? [...(atual[p.id] ?? []), a.id] : (atual[p.id] ?? []).filter((id) => id !== a.id) }))} />
                  {a.nome} (+{formatBRL(a.preco)})
                </label>)}
              </div>}
            </div>;
            })}
          </div>
          {!cardapioQ.isLoading && disponiveis.length === 0 && <EmptyState compacto titulo="Nenhum produto disponível" descricao="Ative produtos no cardápio para incluir pedidos." />}
        </div>
        <aside className="space-y-3 rounded-card border border-line bg-bg-soft p-4 lg:sticky lg:top-24 lg:self-start">
          <h2 className="font-semibold">Resumo do pedido</h2>
          <p className="text-sm text-muted">{itens.length} produto(s)</p>
          {itens.length > 0 && <ul className="max-h-48 space-y-2 overflow-y-auto text-sm">{itens.map((i) => {
            const produto = disponiveis.find((p) => p.id === i.produtoId)!;
            const adicionais = (cardapioQ.data?.adicionais ?? []).filter((a) => i.adicionaisIds.includes(a.id)).reduce((s, a) => s + a.preco, 0);
            const peso = produto.unidade?.toLowerCase() === "kg";
            return <li key={i.produtoId} className="flex justify-between gap-3"><span className="min-w-0 truncate text-muted">{peso ? `${i.quantidade.toLocaleString("pt-BR", { minimumFractionDigits: 3 })} kg` : `${i.quantidade}×`} {produto.nome}</span><span className="shrink-0">{formatBRL(round2((precoDelivery(produto.preco, produto.precoDelivery) + adicionais) * i.quantidade))}</span></li>;
          })}</ul>}
          <div className="flex justify-between border-t border-line pt-3 font-semibold"><span>Total</span><span>{formatBRL(total)}</span></div>
          <Field label="Forma de pagamento"><Select value={formaPagamento} onChange={(e) => setFormaPagamento(e.target.value as "dinheiro" | "pix" | "credito" | "debito")}><option value="pix">Pix (confirmar recebimento)</option><option value="dinheiro">Dinheiro (aguardar recebimento)</option><option value="credito">Cartão de crédito (aguardar pagamento)</option><option value="debito">Cartão de débito (aguardar pagamento)</option></Select></Field>
          <Button block disabled={!nome.trim() || !celular.trim() || endereco.trim().length < 5 || itens.length === 0} loading={criar.isPending} onClick={() => criar.mutate()}>{formaPagamento === "pix" ? "Confirmar Pix e pedido" : "Criar pedido · aguardar pagamento"}</Button>
          <p className="text-xs text-subtle">{formaPagamento === "pix" ? "Confirme somente após receber o Pix. O lançamento será incluído no caixa aberto." : "O pedido aparecerá no Delivery como aguardando pagamento e poderá ser recebido no caixa."}</p>
        </aside>
      </div>
    </Card>}

    <Card>
      <CardHeader><CardTitle>Pedidos recentes</CardTitle></CardHeader>
      <div className="relative border-b border-line p-4"><Search className="pointer-events-none absolute left-7 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" /><Input className="pl-9" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por pedido, cliente ou celular" /></div>
      {deliveryQ.isError ? <div className="p-4"><ErrorState onRetry={() => deliveryQ.refetch()} /></div> : deliveryQ.isLoading ? <div className="p-4"><SkeletonLista /></div> : pedidos.length === 0 ? <div className="p-4"><EmptyState titulo="Nenhum pedido de delivery" descricao="Os pedidos recebidos pela equipe aparecerão aqui." /></div> : <ul className="divide-y divide-line">
        {pedidos.map((p) => { const index = ETAPAS.indexOf(p.statusEntrega as typeof ETAPAS[number]); const finalizado = p.statusEntrega === "entregue"; const proximaAcao = ["Iniciar preparo", "Marcar pronto", "Saiu para entrega", "Marcar entregue"][index] ?? "Avançar"; const pagamentoLabel = ({ dinheiro: "Dinheiro", pix: "Pix", credito: "Cartão de crédito", debito: "Cartão de débito" } as Record<string, string>)[p.formaPagamento ?? ""] ?? "Não informado"; return <li key={p.id} className="grid gap-3 p-4 lg:grid-cols-[1fr_auto] lg:items-center">
          <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><b>Pedido #{p.numero}</b><span className="rounded-full bg-gold-soft px-2.5 py-1 text-xs font-medium text-gold">{ETAPAS_LABEL[p.statusEntrega] ?? "Recebido"}</span><span className={`rounded-full px-2.5 py-1 text-xs font-medium ${p.status === "fechada" ? "bg-ok-soft text-ok" : "bg-warn-soft text-warn"}`}>{p.status === "fechada" ? "Pago" : "Aguardando pagamento"}</span><span className="text-xs text-subtle">{formatHora(p.abertaEm)}</span></div>
            <p className="mt-1 text-sm">{p.clienteNome} · {p.clienteCelular}</p><p className="text-sm text-muted">{p.enderecoEntrega}</p>
            <p className="text-xs text-subtle">Forma escolhida: {pagamentoLabel}</p>
            <p className="mt-2 text-sm text-muted">{p.pedidos.flatMap((ped) => ped.itens).filter((i) => i.status !== "cancelado").map((i) => `${i.unidade?.toLowerCase() === "kg" ? `${Number(i.quantidade).toLocaleString("pt-BR", { minimumFractionDigits: 3 })} kg` : `${i.quantidade}×`} ${i.nome}`).join(" · ")}</p>
            <p className="mt-1 font-semibold">{formatBRL(p.total)}</p>
          </div>
          <div className="flex flex-wrap gap-2">{!finalizado && <Button size="sm" loading={avancar.isPending && avancar.variables === p.id} onClick={() => avancar.mutate(p.id)}>{proximaAcao}<ArrowRight className="h-4 w-4" /></Button>}
            {p.status !== "fechada" && p.status !== "cancelada" && <Link href={`/caixa?delivery=${p.id}`} className="inline-flex h-9 items-center gap-1 rounded-[10px] border border-line px-3 text-sm"><Check className="h-4 w-4" /> Abrir no caixa</Link>}
          </div>
        </li>; })}
      </ul>}
    </Card>

    {(papel === "admin" || papel === "caixa") && <Card>
      <CardHeader><CardTitle><span className="inline-flex items-center gap-2"><Truck className="h-5 w-5 text-gold" /> Mais vendidos no Delivery</span></CardTitle></CardHeader>
      <div className="flex flex-wrap items-end gap-3 border-b border-line p-4">
        <Field label="De"><Input type="date" value={de} onChange={(e) => setDe(e.target.value)} /></Field><Field label="Até"><Input type="date" value={ate} onChange={(e) => setAte(e.target.value)} /></Field>
      </div>
      {rankingQ.isError ? <div className="p-4"><ErrorState onRetry={() => rankingQ.refetch()} /></div> : rankingQ.isLoading ? <div className="p-4"><SkeletonLista /></div> : !rankingQ.data?.length ? <div className="p-4"><EmptyState compacto titulo="Sem vendas no período" descricao="O ranking será preenchido conforme os pedidos de delivery forem registrados." /></div> : <ol className="divide-y divide-line">
        {rankingQ.data.map((p, i) => <li key={`${p.nome}-${p.unidade ?? ""}`} className="flex items-center gap-3 p-4"><span className="grid h-8 w-8 place-items-center rounded-full bg-gold-soft text-sm font-semibold text-gold">{i + 1}</span><b className="flex-1">{p.nome}</b><span className="text-sm text-muted">{p.unidade?.toLowerCase() === "kg" ? `${p.quantidade.toLocaleString("pt-BR", { minimumFractionDigits: 3 })} kg` : `${p.quantidade} vendidos`}</span><span className="w-24 text-right text-sm font-medium">{formatBRL(p.total)}</span></li>)}
      </ol>}
    </Card>}
  </div>;
}
