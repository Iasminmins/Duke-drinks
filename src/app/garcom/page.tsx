"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BellRing, Plus, Receipt, Search, Trash2, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/empty-state";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ClienteDialog } from "@/components/garcom/cliente-dialog";
import { listarClientesDelivery } from "@/services/pedidos.service";
import { getEstabelecimento } from "@/services/config.service";
import { abrirComanda, listarCartoes, listarClientesHistorico, listarComandasAtendimento, listarMesas } from "@/services/mesas.service";
import { cancelarComanda } from "@/services/comandas.service";
import { useNow } from "@/hooks/useNow";
import { formatBRL, tempoDesde } from "@/lib/format";
import { mensagemErro } from "@/lib/errors";
import { cn } from "@/lib/utils";
import type { ComandaDetalhada } from "@/types";
import { useSession } from "@/stores/session";

type Filtro = "todas" | "chamando" | "conta" | "fechada";
const FILTROS: { id: Filtro; label: string }[] = [
  { id: "todas", label: "Todas" },
  { id: "chamando", label: "Chamando" },
  { id: "conta", label: "Pediu a conta" },
  { id: "fechada", label: "Fechadas" },
];

const chamando = (c: ComandaDetalhada) => c.chamandoGarcom && c.status === "aberta";
const conta = (c: ComandaDetalhada) => c.status === "aguardando_pagamento";
const fechada = (c: ComandaDetalhada) => c.status === "fechada";
const peso = (c: ComandaDetalhada) => (chamando(c) ? 0 : conta(c) ? 1 : fechada(c) ? 3 : 2);

export default function ComandasPage() {
  const papel = useSession((s) => s.usuario?.papel);
  const router = useRouter();
  const queryClient = useQueryClient();
  const agora = useNow(30_000);
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [busca, setBusca] = useState("");
  const [abrir, setAbrir] = useState(false);
  const [excluir, setExcluir] = useState<ComandaDetalhada | null>(null);
  const estQ = useQuery({ queryKey: ["estabelecimento"], queryFn: getEstabelecimento });
  const deliveryAtivo = !!estQ.data && estQ.data.modulos?.delivery === true;
  const q = useQuery({ queryKey: ["comandas-atendimento"], queryFn: listarComandasAtendimento, refetchInterval: 5_000 });
  const clientesQ = useQuery({ queryKey: ["clientes-delivery"], queryFn: listarClientesDelivery, enabled: abrir && deliveryAtivo });
  const clientesHistoricoQ = useQuery({ queryKey: ["clientes-comanda-historico"], queryFn: listarClientesHistorico, enabled: abrir });
  const mesasQ = useQuery({ queryKey: ["mesas"], queryFn: listarMesas });
  const cartoesQ = useQuery({ queryKey: ["cartoes"], queryFn: listarCartoes });

  const nova = useMutation({
    mutationFn: abrirComanda,
    onSuccess: (c) => {
      setAbrir(false);
      toast.success(
        (cartoesQ.data ?? []).length
          ? `Comanda ${c.numero} aberta. Entregue o cartão ${c.numero} ao cliente.`
          : `Comanda ${c.numero} aberta. Mostre o QR para o cliente.`,
      );
      router.push(`/garcom/comanda/${c.numero}`);
    },
    onError: (e) => toast.error(mensagemErro(e)),
  });

  const removerComanda = useMutation({
    mutationFn: () => cancelarComanda(excluir!.id),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["comandas-ativas"] }),
        queryClient.invalidateQueries({ queryKey: ["comandas-atendimento"] }),
        queryClient.invalidateQueries({ queryKey: ["comandas-caixa"] }),
        queryClient.invalidateQueries({ queryKey: ["historico"] }),
      ]);
      toast.success("Comanda cancelada e removida das ativas");
      setExcluir(null);
    },
    onError: (e) => toast.error(mensagemErro(e)),
  });

  const todas = q.data ?? [];
  const clientesParaBuscar = [...new Map([
    ...(clientesHistoricoQ.data ?? []).map((cliente) => ({ ...cliente, endereco: "", observacao: "", atualizadoEm: "" })),
    ...(clientesQ.data ?? []),
  ].map((cliente) => [cliente.celular.replace(/\D/g, "") || cliente.nome.trim().toLocaleLowerCase("pt-BR"), cliente])).values()];
  const totalFechadas = todas.filter(fechada).length;
  const termo = busca.trim().toLowerCase();
  const lista = todas
    .filter((c) => (filtro === "chamando" ? chamando(c) : filtro === "conta" ? conta(c) : filtro === "fechada" ? fechada(c) : true))
    .filter((c) => !termo || String(c.numero) === termo.replace(/^#/, "") || (c.clienteNome ?? "").toLowerCase().includes(termo))
    .sort((a, b) => peso(a) - peso(b) || a.numero - b.numero);

  return (
    <div>
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl">Comandas</h1>
          <p className="text-sm text-muted">{q.data ? `${todas.length - totalFechadas} em andamento · ${totalFechadas} ${totalFechadas === 1 ? "fechada" : "fechadas"} nesta sessão` : " "}</p>
        </div>
        <div className="flex gap-2">
          {papel !== "admin" && deliveryAtivo && <Link href="/delivery" className="inline-flex h-11 items-center gap-2 rounded-[10px] border border-line bg-surface px-3 text-sm"><Truck className="h-4 w-4" /> Delivery</Link>}
          <Button onClick={() => setAbrir(true)}><Plus className="h-5 w-5" /> Nova comanda</Button>
        </div>
      </div>

      <div className="relative mt-4">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
        <Input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar por número ou nome"
          aria-label="Buscar comanda por número ou nome"
          className="pl-9"
        />
      </div>

      <div className="scrollbar-none -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1">
        {FILTROS.map((f) => {
          const n = f.id === "chamando" ? todas.filter(chamando).length : f.id === "conta" ? todas.filter(conta).length : f.id === "fechada" ? todas.filter(fechada).length : 0;
          return (
            <button
              key={f.id}
              onClick={() => setFiltro(f.id)}
              aria-pressed={filtro === f.id}
              className={cn(
                "flex h-9 shrink-0 items-center gap-2 rounded-full border px-3.5 text-sm",
                filtro === f.id ? "border-gold bg-gold font-semibold text-bg" : "border-line text-muted",
              )}
            >
              {f.label}
              {n > 0 && <span className="tabular-nums opacity-70">{n}</span>}
            </button>
          );
        })}
      </div>

      {q.isError && <ErrorState onRetry={() => q.refetch()} />}
      <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
        {q.isLoading && Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-[76px]" />)}
        {lista.map((c) => {
          const somenteLeitura = fechada(c);
          const conteudo = (
            <>
              <span className="grid h-14 min-w-14 place-items-center rounded-lg bg-bg px-2 font-display text-3xl leading-none text-gold">{c.numero}</span>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate font-semibold">Comanda {c.numero} · {c.clienteNome ?? "Sem nome"}</span>
                <span className="block text-xs text-muted">
                  {somenteLeitura ? `Fechada ${tempoDesde(c.fechadaEm ?? c.abertaEm, agora)}` : tempoDesde(c.abertaEm, agora)}
                  {c.mesaNumero ? ` · Mesa ${c.mesaNumero}` : ""}
                </span>
              </span>
              <span className="flex flex-col items-end gap-1">
                <span className="font-semibold tabular-nums">{formatBRL(somenteLeitura ? c.totais.pago : c.totais.total)}</span>
                {somenteLeitura ? <span className="rounded-full bg-red-soft px-2 py-0.5 text-xs text-danger-fg">Fechada</span> : chamando(c) ? <BellRing className="h-4 w-4 text-danger-fg" /> : conta(c) ? <Receipt className="h-4 w-4 text-gold" /> : null}
              </span>
            </>
          );
          return (
            <li key={c.id}>
              <div className={cn(
                "flex items-center rounded-card border-2",
                somenteLeitura ? "border-red/40 bg-red-soft" : chamando(c) ? "animate-pulse border-red bg-red-soft" : conta(c) ? "border-gold bg-gold-soft" : "border-ok/60 bg-ok/20",
              )}>
                {somenteLeitura ? <div className="flex min-w-0 flex-1 items-center gap-3 p-3">{conteudo}</div> : <>
                  <Link href={`/garcom/comanda/${c.numero}`} className="flex min-w-0 flex-1 items-center gap-3 p-3 transition-transform active:scale-[0.98]">{conteudo}</Link>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="mr-2 shrink-0 text-danger-fg"
                    aria-label={`Excluir comanda ${c.numero}`}
                    onClick={() => setExcluir(c)}
                  >
                    <Trash2 className="h-4 w-4" /> <span className="hidden sm:inline">Excluir</span>
                  </Button>
                </>}
              </div>
            </li>
          );
        })}
      </ul>
      {q.data && lista.length === 0 && (
        <EmptyState
          compacto
          titulo={todas.length === 0 ? "Nenhuma comanda" : "Nada encontrado"}
          descricao={todas.length === 0 ? "Toque em Nova comanda quando chegar o primeiro cliente." : "Confira o filtro, número ou nome."}
        />
      )}

      <ClienteDialog
        open={abrir}
        onClose={() => setAbrir(false)}
        titulo="Nova comanda"
        descricao="Cada pessoa tem a sua comanda individual. Depois de abrir, mostre o QR para o cliente escanear."
        confirmar="Abrir comanda"
        loading={nova.isPending}
        mesas={mesasQ.data ?? []}
        cartoes={cartoesQ.data ?? []}
        celularObrigatorio={estQ.data?.celularObrigatorioComanda ?? true}
        clientes={clientesParaBuscar}
        onSalvar={(nome, celular, o) => nova.mutate({ nome, celular, mesaId: o.mesaId, numero: o.numero })}
      />

      <ConfirmDialog
        open={excluir !== null}
        onClose={() => setExcluir(null)}
        onConfirm={() => removerComanda.mutate()}
        titulo={excluir ? `Excluir comanda ${excluir.numero}?` : "Excluir comanda?"}
        descricao="A comanda será cancelada e sairá da lista de ativas. O histórico e os pedidos serão mantidos. Comandas com pagamentos precisam ser estornadas no caixa antes."
        confirmar="Excluir comanda"
        perigo
        loading={removerComanda.isPending}
      />
    </div>
  );
}
