"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Receipt, Search, ScanBarcode, Truck } from "lucide-react";
import { Tabs } from "@/components/ui/tabs";
import { SkeletonLista } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { ComandaDetalhe } from "@/components/caixa/comanda-detalhe";
import { listarComandas } from "@/services/comandas.service";
import { getCaixaAberto } from "@/services/caixa.service";
import { getEstabelecimento } from "@/services/config.service";
import { formatBRL, tempoDesde } from "@/lib/format";
import { dataISOEmFuso } from "@/lib/data";
import { cn } from "@/lib/utils";
import { useSession } from "@/stores/session";

type Filtro = "todas" | "aguardando_pagamento" | "aberta" | "fechada";

export default function CaixaComandas() {
  const papel = useSession((s) => s.usuario?.papel);
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [busca, setBusca] = useState("");
  const [selecionada, setSelecionada] = useState<string | null>(null);
  const [diaFechadas, setDiaFechadas] = useState(dataISOEmFuso);

  const q = useQuery({ queryKey: ["comandas-caixa", diaFechadas], queryFn: () => listarComandas(["aberta", "aguardando_pagamento", "fechada"], diaFechadas) });
  const caixaQ = useQuery({ queryKey: ["caixa-aberto"], queryFn: getCaixaAberto });
  const estQ = useQuery({ queryKey: ["estabelecimento"], queryFn: getEstabelecimento });

  const comandas = q.data ?? [];
  const lista = comandas
    .filter((c) => filtro === "todas" || c.status === filtro)
    .filter((c) => {
      const q = busca.trim().toLowerCase();
      return !q || String(c.numero).startsWith(q.replace(/^#/, "")) || (c.clienteNome ?? "").toLowerCase().includes(q);
    });
  const atual = q.data?.find((c) => c.id === selecionada);
  const aguardando = comandas.filter((c) => c.status === "aguardando_pagamento").length;
  const fechadas = comandas.filter((c) => c.status === "fechada").length;

  // Prioriza a comanda indicada no link. Sem alvo, abre a primeira no desktop.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get("comanda") ?? params.get("delivery");
    if (id && q.data?.some((c) => c.id === id)) {
      setSelecionada(id);
      return;
    }
    if (!selecionada && lista.length && window.matchMedia("(min-width: 1024px)").matches) setSelecionada(lista[0].id);
  }, [lista, q.data, selecionada]);

  return (
    <div className="-mx-4 -my-6 lg:-mx-8">
      {caixaQ.data === null && (
        <div className="flex flex-wrap items-center gap-3 border-b border-red/40 bg-red-soft px-4 py-3 text-sm lg:px-8">
          <span className="flex-1">O caixa está fechado. Abra o caixa para registrar pagamentos.</span>
          <Link href="/caixa/dia" className="rounded-lg bg-red px-3 py-1.5 font-semibold text-cream">Abrir caixa</Link>
        </div>
      )}
      {estQ.data?.modulos?.balcao && <Link href="/caixa/balcao" className="flex min-h-14 items-center gap-3 border-b border-gold/30 bg-gold-soft px-4 py-3 font-semibold text-cream hover:bg-gold/20 lg:px-8"><ScanBarcode className="h-5 w-5 text-gold" /><span className="flex-1">Caixa de balcão</span><span className="text-sm text-muted">Bipe produtos para iniciar uma venda →</span></Link>}
      {papel !== "admin" && estQ.data?.modulos?.delivery === true && <Link href="/delivery" className="flex min-h-12 items-center gap-3 border-b border-line px-4 py-3 font-semibold text-cream hover:bg-surface lg:px-8"><Truck className="h-5 w-5 text-gold" /><span className="flex-1">Delivery</span><span className="text-sm text-muted">Registrar e acompanhar entregas →</span></Link>}
      <div className="flex h-[calc(100dvh-64px)] lg:h-[calc(100dvh-80px)]">
        {/* lista */}
        <aside className={cn("flex w-full shrink-0 flex-col border-r border-line lg:w-[360px]", selecionada && "hidden lg:flex")}>
          <div className="space-y-3 border-b border-line p-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
              <input
                inputMode="numeric"
                placeholder="Buscar comanda ou nome"
                aria-label="Buscar por número da comanda ou nome"
                value={busca}
                onChange={(e) => setBusca(e.target.value.replace(/\D/g, ""))}
                className="h-11 w-full rounded-[10px] border border-line bg-bg-soft pl-9 pr-3 text-sm focus:border-gold focus:outline-none"
              />
            </div>
            <Tabs
              valor={filtro}
              onChange={setFiltro}
              className="w-full [&>button]:flex-1 [&>button]:justify-center"
              opcoes={[
                { valor: "todas", label: "Todas" },
                { valor: "aguardando_pagamento", label: "Conta", contador: aguardando },
                { valor: "aberta", label: "Abertas" },
                { valor: "fechada", label: "Fechadas", contador: fechadas },
              ]}
            />
            {filtro === "fechada" && <div className="flex items-end gap-2">
              <label className="flex-1 text-xs text-muted">Dia do fechamento<input type="date" value={diaFechadas} onChange={(e) => setDiaFechadas(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-line bg-bg-soft px-3 text-sm text-cream" /></label>
              <button type="button" onClick={() => setDiaFechadas(dataISOEmFuso())} className="h-10 rounded-lg border border-line px-3 text-sm font-medium text-muted hover:bg-surface">Hoje</button>
            </div>}
          </div>
          <div className="flex-1 overflow-y-auto p-2">
            {q.isLoading && <SkeletonLista linhas={5} className="p-2" />}
            {q.isError && <ErrorState onRetry={() => q.refetch()} />}
            {q.data && lista.length === 0 && <EmptyState compacto titulo="Nenhuma comanda" descricao="Nada neste filtro agora." />}
            <ul className="space-y-1">
              {lista.map((c) => (
                <li key={c.id}>
                  <button
                    onClick={() => setSelecionada(c.id)}
                    aria-current={selecionada === c.id}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-lg p-3 text-left transition-colors",
                      selecionada === c.id ? "bg-surface-2 ring-1 ring-gold/50" : "hover:bg-surface",
                    )}
                  >
                    <span
                      className={cn(
                        "grid h-12 w-12 shrink-0 place-items-center rounded-lg font-display text-2xl",
                        c.status === "aguardando_pagamento" ? "bg-gold text-bg" : "bg-surface-2",
                      )}
                    >
                      {c.numero}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">Comanda {c.numero}{c.clienteNome ? ` · ${c.clienteNome}` : ""}</span>
                      <span className="block text-xs text-subtle">{c.status === "fechada" ? `Fechada ${c.fechadaEm ? tempoDesde(c.fechadaEm) : "recentemente"}` : `Aberta há ${tempoDesde(c.abertaEm)}`} · {c.pedidos.length} pedido(s)</span>
                    </span>
                    <span className="text-right">
                      <span className="block font-semibold tabular-nums">{formatBRL(c.status === "fechada" ? c.totais.pago : c.totais.total)}</span>
                      {c.status === "aguardando_pagamento" ? (
                        <Receipt className="ml-auto mt-0.5 h-4 w-4 text-gold" />
                      ) : c.status === "fechada" ? (
                        <StatusBadge tipo="comanda" status="fechada" />
                      ) : null}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </aside>

        {/* detalhe */}
        <section className={cn("min-w-0 flex-1 flex-col", selecionada ? "flex" : "hidden lg:flex")}>
          {atual ? (
            <>
              <button onClick={() => setSelecionada(null)} className="flex items-center gap-2 border-b border-line px-4 py-3 text-sm text-muted lg:hidden">
                <ArrowLeft className="h-4 w-4" /> Comandas
              </button>
              <div className="min-h-0 flex-1">
                <ComandaDetalhe comanda={atual} taxaPercent={estQ.data?.taxaServicoPadrao ?? 10} caixaAberto={!!caixaQ.data} />
              </div>
            </>
          ) : (
            <div className="grid flex-1 place-items-center">
              <EmptyState titulo="Selecione uma comanda" descricao="As comandas que pediram a conta aparecem primeiro." />
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
