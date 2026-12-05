"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Clock, LogOut, Maximize, Minimize, Undo2, Volume2, VolumeX } from "lucide-react";
import { Coroa } from "@/components/brand/coroa";
import { ErrorState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Mascote } from "@/components/brand/mascote";
import { avancarTicket, listarTickets, voltarTicket } from "@/services/pedidos.service";
import { getCardapio } from "@/services/cardapio.service";
import { useNow } from "@/hooks/useNow";
import { useSession } from "@/stores/session";
import { tocarAlerta } from "@/lib/som";
import { minutosDesde, tempoDesde } from "@/lib/format";
import { mensagemErro } from "@/lib/errors";
import { cn } from "@/lib/utils";
import type { StatusPedido, TicketKds } from "@/types";

const COLUNAS: { status: StatusPedido; titulo: string; acao: string; cor: string }[] = [
  { status: "recebido", titulo: "Recebido", acao: "Iniciar preparo", cor: "bg-info" },
  { status: "preparando", titulo: "Preparando", acao: "Marcar pronto", cor: "bg-warn" },
  { status: "pronto", titulo: "Pronto", acao: "Retirado", cor: "bg-ok" },
];

const ATRASO_AMARELO = 10;
const ATRASO_VERMELHO = 20;

export function KdsBoard({ setor, nome }: { setor: string; nome: string }) {
  const router = useRouter();
  const sair = useSession((s) => s.sair);
  const integrado = useSession((s) => s.usuario?.papel === "admin");
  const agora = useNow(10_000);
  const relogio = useNow(1000);
  const [som, setSom] = useState(false);
  const [soAtrasados, setSoAtrasados] = useState(false);
  const [colunaMobile, setColunaMobile] = useState<StatusPedido>("recebido");
  const [telaCheia, setTelaCheia] = useState(false);
  const [novos, setNovos] = useState<Set<string>>(new Set());
  const conhecidos = useRef<Set<string> | null>(null);

  const q = useQuery({
    queryKey: ["kds", setor],
    queryFn: () => listarTickets(setor),
  });
  const setoresQ = useQuery({ queryKey: ["kds-setores"], queryFn: getCardapio, staleTime: 60_000 });
  const nomeSetor = setoresQ.data?.setores.find((s) => s.slug === setor)?.nome ?? nome;

  // destaca tickets que acabaram de chegar
  useEffect(() => {
    if (!q.data) return;
    const ids = new Set(q.data.map((t) => t.pedidoId));
    if (conhecidos.current) {
      const chegaram = [...ids].filter((id) => !conhecidos.current!.has(id));
      if (chegaram.length) {
        setNovos((s) => new Set([...s, ...chegaram]));
        setTimeout(() => setNovos((s) => new Set([...s].filter((x) => !chegaram.includes(x)))), 3000);
        if (som) tocarAlerta();
      }
    }
    conhecidos.current = ids;
  }, [q.data, som]);

  useEffect(() => {
    const onFs = () => setTelaCheia(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const avancar = useMutation({
    mutationFn: (t: TicketKds) => avancarTicket(t.pedidoId, setor),
    onError: (e) => toast.error(mensagemErro(e)),
  });
  const voltar = useMutation({
    mutationFn: (t: TicketKds) => voltarTicket(t.pedidoId, setor),
    onError: (e) => toast.error(mensagemErro(e)),
  });

  const tickets = useMemo(() => {
    const lista = q.data ?? [];
    return soAtrasados ? lista.filter((t) => minutosDesde(t.criadoEm, agora) >= ATRASO_AMARELO) : lista;
  }, [q.data, soAtrasados, agora]);

  const atrasados = (q.data ?? []).filter((t) => minutosDesde(t.criadoEm, agora) >= ATRASO_AMARELO && t.status !== "pronto").length;

  return (
    <div className={cn("flex flex-col overflow-hidden bg-bg", integrado ? "h-[calc(100dvh-6.5rem)] lg:h-[calc(100dvh-8rem)]" : "h-dvh")}>
      {/* header fino */}
      <header className="flex shrink-0 flex-col gap-2 border-b border-line bg-bg-soft px-3 py-2 sm:h-14 sm:flex-row sm:items-center sm:gap-4 sm:px-4 sm:py-0">
        <div className="flex min-w-0 items-center gap-2 sm:flex-1">
          <Coroa className="h-4 w-6 shrink-0 text-gold" />
          <span className="min-w-0 flex-1 truncate font-display text-lg tracking-wide sm:text-2xl"><span className="hidden sm:inline">Produção · </span>{nomeSetor}</span>
          <span aria-label={`${q.data?.length ?? 0} pedidos em aberto`} className="shrink-0 rounded-full bg-surface px-2 py-1 text-xs sm:px-3 sm:text-sm">
            <b className="text-gold">{q.data?.length ?? 0}</b><span className="hidden sm:inline"> em aberto</span>
          </span>
          {atrasados > 0 && (
            <span aria-label={`${atrasados} pedidos atrasados`} className="shrink-0 rounded-full bg-red-soft px-2 py-1 text-xs font-semibold text-danger-fg sm:px-3 sm:text-sm">{atrasados}<span className="hidden sm:inline"> atrasados</span></span>
          )}
        </div>
        <span className="hidden items-center gap-1.5 font-mono text-lg tabular-nums text-muted sm:flex">
          <Clock className="h-4 w-4" />
          {new Date(relogio).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
        </span>

        <div className="flex items-center justify-between gap-2 sm:ml-auto sm:justify-start">
          <button
            onClick={() => setSoAtrasados((v) => !v)}
            aria-pressed={soAtrasados}
            className={cn(
              "h-9 rounded-lg border px-2 text-xs font-medium sm:h-10 sm:px-3 sm:text-sm",
              soAtrasados ? "border-red bg-red text-cream" : "border-line text-muted hover:text-cream",
            )}
          >
            Só atrasados
          </button>
          <button
            onClick={() => {
              setSom((v) => !v);
              if (!som) tocarAlerta();
            }}
            aria-label={som ? "Desativar som" : "Ativar som"}
            className={cn(
              "flex h-9 items-center gap-2 rounded-lg border px-2 text-sm sm:h-10 sm:px-3",
              som ? "border-line text-cream" : "animate-pulse border-gold bg-gold-soft text-gold",
            )}
          >
            {som ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            <span className="hidden md:inline">{som ? "Som ligado" : "Ativar som"}</span>
          </button>
          <button
            onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())}
            aria-label="Tela cheia"
            className="grid h-9 w-9 place-items-center rounded-lg border border-line text-muted hover:text-cream sm:h-10 sm:w-10"
          >
            {telaCheia ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
          </button>
          <button
            onClick={() => {
              sair();
              router.replace("/login");
            }}
            aria-label="Sair"
            className="grid h-9 w-9 place-items-center rounded-lg border border-line text-muted hover:text-cream sm:h-10 sm:w-10"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      {q.isError ? (
        <ErrorState onRetry={() => q.refetch()} />
      ) : (
        <>
        <div className="grid shrink-0 grid-cols-3 gap-2 px-3 pt-3 xl:hidden" role="tablist" aria-label="Etapas de produção">
          {COLUNAS.map((col) => {
            const count = tickets.filter((ticket) => ticket.status === col.status).length;
            const ativa = colunaMobile === col.status;
            return <button key={col.status} role="tab" aria-selected={ativa} onClick={() => setColunaMobile(col.status)} className={cn("flex min-h-11 min-w-0 items-center justify-center gap-1 rounded-lg border px-1.5 text-xs font-semibold", ativa ? "border-gold bg-gold-soft text-gold" : "border-line text-muted")}>
              <span className="truncate">{col.titulo}</span><span className="shrink-0 rounded-full bg-surface-2 px-1.5 py-0.5 tabular-nums">{count}</span>
            </button>;
          })}
        </div>
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 p-3 xl:grid-cols-3">
          {COLUNAS.map((col) => {
            const daColuna = tickets.filter((t) => t.status === col.status);
            return (
              <section key={col.status} className={cn("flex min-h-0 flex-col rounded-card border border-line bg-bg-soft", col.status !== colunaMobile && "hidden xl:flex")} aria-label={col.titulo}>
                <h2 className="flex shrink-0 items-center gap-2 border-b border-line px-4 py-3">
                  <span className={cn("h-2.5 w-2.5 rounded-full", col.cor)} />
                  <span className="font-display text-2xl">{col.titulo}</span>
                  <span className="ml-auto rounded-full bg-surface-2 px-2.5 py-0.5 text-sm font-semibold tabular-nums">{daColuna.length}</span>
                </h2>
                <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
                  {q.isLoading &&
                    Array.from({ length: 2 }, (_, i) => <Skeleton key={i} className="h-40 w-full" />)}
                  {!q.isLoading && daColuna.length === 0 && (
                    <div className="flex flex-col items-center py-10 text-center text-sm text-subtle">
                      {col.status === "recebido" ? (
                        <>
                          <Mascote className="mb-3 h-14 w-14 opacity-60" />
                          Nenhum pedido novo. Bora!
                        </>
                      ) : (
                        "Vazio"
                      )}
                    </div>
                  )}
                  {daColuna.map((t) => (
                    <OrderCard
                      key={t.pedidoId}
                      ticket={t}
                      agora={agora}
                      novo={novos.has(t.pedidoId)}
                      acao={col.acao}
                      onAvancar={() => avancar.mutate(t)}
                      onVoltar={col.status !== "recebido" ? () => voltar.mutate(t) : undefined}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
        </>
      )}
    </div>
  );
}

function OrderCard({
  ticket,
  agora,
  novo,
  acao,
  onAvancar,
  onVoltar,
}: {
  ticket: TicketKds;
  agora: number;
  novo: boolean;
  acao: string;
  onAvancar: () => void;
  onVoltar?: () => void;
}) {
  const min = minutosDesde(ticket.criadoEm, agora);
  const nivel = ticket.status === "pronto" ? "ok" : min >= ATRASO_VERMELHO ? "red" : min >= ATRASO_AMARELO ? "warn" : "ok";
  const timerCor = {
    ok: "bg-surface-2 text-cream",
    warn: "bg-warn text-bg",
    red: "bg-red text-cream animate-pulse",
  }[nivel];

  return (
    <article
      className={cn(
        "overflow-hidden rounded-card border bg-surface",
        nivel === "red" ? "border-red" : nivel === "warn" ? "border-warn/60" : "border-line",
        novo && "animate-glow",
      )}
    >
      <header className="flex items-center gap-3 border-b border-line px-3 py-2.5">
                          <span className="font-display text-4xl leading-none text-gold">#{ticket.comandaNumero}</span>
        <span className="min-w-0 truncate text-xs text-subtle">#{ticket.numero}{ticket.clienteNome ? ` · ${ticket.clienteNome}` : ""}</span>
        {ticket.origem === "delivery" && <span className="rounded bg-gold-soft px-2 py-1 text-[10px] font-semibold uppercase text-gold">Delivery</span>}
        <span className={cn("ml-auto rounded-md px-2 py-1 font-mono text-sm font-bold tabular-nums", timerCor)}>
          {tempoDesde(ticket.criadoEm, agora)}
        </span>
      </header>
      <ul className="space-y-2 px-3 py-3">
        {ticket.itens.map((i) => (
          <li key={i.id}>
            <div className="flex items-baseline gap-2">
              <span className="font-display text-2xl leading-none text-cream tabular-nums">{i.unidade?.toLowerCase() === "kg" ? `${Number(i.quantidade).toLocaleString("pt-BR", { minimumFractionDigits: 3 })} kg` : `${i.quantidade}×`}</span>
              <span className="text-[17px] font-semibold leading-tight">{i.nome}</span>
            </div>
            {i.adicionais.length > 0 && (
              <p className="ml-8 text-sm text-info">+ {i.adicionais.map((a) => a.nome).join(", ")}</p>
            )}
            {i.observacao && (
              <p className="ml-8 mt-1 inline-block rounded bg-gold px-2 py-0.5 text-sm font-bold text-bg">⚠ {i.observacao}</p>
            )}
          </li>
        ))}
      </ul>
      <footer className="flex gap-2 border-t border-line p-2">
        {onVoltar && (
          <button onClick={onVoltar} aria-label="Voltar etapa" className="grid h-14 w-14 shrink-0 place-items-center rounded-lg border border-line text-muted hover:text-cream">
            <Undo2 className="h-5 w-5" />
          </button>
        )}
        <button
          onClick={onAvancar}
          className={cn(
            "h-14 flex-1 rounded-lg text-base font-bold transition-transform active:scale-[0.98]",
            ticket.status === "recebido" && "bg-info text-bg",
            ticket.status === "preparando" && "bg-ok text-bg",
            ticket.status === "pronto" && "bg-surface-2 text-cream",
          )}
        >
          {acao}
        </button>
      </footer>
    </article>
  );
}
