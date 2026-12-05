"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { useMarca } from "@/components/brand/marca";
import { Coroa } from "@/components/brand/coroa";
import { useTema } from "@/components/brand/temas";
import { CardapioSomenteVisualizar } from "@/components/cliente/cardapio-somente-visualizar";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState } from "@/components/ui/empty-state";
import { Skeleton, SkeletonLista } from "@/components/ui/skeleton";
import { useQuery } from "@tanstack/react-query";
import { getCardapio } from "@/services/cardapio.service";
import { entrarPorCartao, entrarPorQr } from "@/services/mesas.service";
import { mensagemErro } from "@/lib/errors";

type Estado =
  | { tipo: "carregando" }
  | { tipo: "livre"; numero: number }
  | { tipo: "confirmar"; numero: number }
  | { tipo: "erro"; msg: string };

const chave = (t: string) => `cartao:${t}`;
const lerSalvo = (t: string) => {
  try {
    return localStorage.getItem(chave(t));
  } catch {
    return null;
  }
};
const salvar = (t: string, comanda: string | null) => {
  try {
    if (comanda) localStorage.setItem(chave(t), comanda);
    else localStorage.removeItem(chave(t));
  } catch {}
};

/**
 * QR fixo impresso no cartão de comanda: /k/<token do cartão>.
 * Leva o cliente para a comanda aberta naquele número. Na primeira vez em cada celular,
 * confirma os 4 últimos dígitos do celular que o garçom anotou.
 */
export function CartaoCliente({ token }: { token: string }) {
  const router = useRouter();
  const [estado, setEstado] = useState<Estado>({ tipo: "carregando" });
  const [digitos, setDigitos] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erroDigitos, setErroDigitos] = useState<string | null>(null);
  const iniciou = useRef(false);
  const cardapioQ = useQuery({ queryKey: ["cardapio"], queryFn: getCardapio, enabled: estado.tipo === "livre" });
  const marca = useMarca();
  const tema = useTema();

  const irPara = (comanda: string) => {
    salvar(token, comanda);
    router.replace(`/c/${comanda}`);
  };

  const verificar = async () => {
    setEstado({ tipo: "carregando" });
    try {
      // este celular já confirmou a comanda atual deste cartão? então entra direto
      const salvo = lerSalvo(token);
      if (salvo) {
        try {
          const c = await entrarPorQr(salvo);
          if (c.status === "aberta" || c.status === "aguardando_pagamento") return irPara(salvo);
        } catch {}
        salvar(token, null);
      }
      const r = await entrarPorCartao(token);
      if (r.situacao === "liberada" && r.token) return irPara(r.token);
      setEstado(r.situacao === "livre" ? { tipo: "livre", numero: r.numero } : { tipo: "confirmar", numero: r.numero });
    } catch (e) {
      setEstado({ tipo: "erro", msg: mensagemErro(e) });
    }
  };

  useEffect(() => {
    if (iniciou.current) return;
    iniciou.current = true;
    void verificar();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (estado.tipo === "livre") {
    const cardapio = cardapioQ.data;
    return (
      <main className="bg-pub min-h-dvh">
        <div className="mx-auto min-h-dvh max-w-[480px] border-line sm:border-x">
          <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-bg/95 px-4 backdrop-blur">
            <Logo compacto />
            <div className="min-w-0 leading-tight">
              <p className="truncate text-[11px] uppercase tracking-widest text-subtle">{marca?.nome ?? "Sua comanda"}</p>
              <p className="font-display text-xl leading-none text-gold">Comanda {estado.numero}</p>
            </div>
          </header>

          <div className="px-4 pb-4 pt-5">
            <div className="flex items-center gap-2 text-gold">
              <Coroa className="h-3 w-5" />
              <span className="text-[11px] font-semibold uppercase tracking-[0.25em]">
                {tema?.selo || "Cardápio"}
              </span>
            </div>
            <p className="mt-1.5 font-display text-[28px] leading-[1.05] text-cream">
              {"Escolha seu pedido enquanto o garçom libera a comanda."}
            </p>
          </div>

          <div className="mx-4 mb-4 rounded-card border border-gold/40 bg-gold-soft p-4">
            <p className="font-semibold">Você já pode consultar o cardápio</p>
            <p className="mt-1 text-sm text-muted">Quando o garçom liberar a comanda {estado.numero}, atualize aqui para fazer seu pedido.</p>
            <Button variant="secondary" className="mt-3" onClick={() => void verificar()}>
              Verificar liberação
            </Button>
          </div>

          {cardapioQ.isLoading && <div className="space-y-4 px-4"><Skeleton className="h-11 w-full rounded-full" /><SkeletonLista linhas={5} /></div>}
          {cardapioQ.isError && <div className="px-4"><ErrorState mensagem="Não foi possível carregar o cardápio desta loja." onRetry={() => void cardapioQ.refetch()} /></div>}
          {cardapio && cardapio.produtos.length === 0 && <div className="px-4"><EmptyState compacto titulo="Cardápio em preparação" descricao="A equipe ainda não publicou produtos para esta comanda." /></div>}
          {cardapio && cardapio.produtos.length > 0 && (
            <CardapioSomenteVisualizar
              categorias={cardapio.categorias}
              produtos={cardapio.produtos}
              adicionais={cardapio.adicionais}
              topoSticky={64}
            />
          )}
        </div>
      </main>
    );
  }

  const confirmar = async () => {
    if (digitos.length !== 4 || enviando) return;
    setEnviando(true);
    setErroDigitos(null);
    try {
      const r = await entrarPorCartao(token, digitos);
      if (r.situacao === "liberada" && r.token) return irPara(r.token);
      if (r.situacao === "livre") setEstado({ tipo: "livre", numero: r.numero });
    } catch (e) {
      setErroDigitos(mensagemErro(e));
      setDigitos("");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <main className="bg-pub flex min-h-dvh flex-col items-center px-5 py-10 text-center">
      <Logo />
      <div className="mt-10 w-full max-w-sm">
        {estado.tipo === "carregando" && (
          <div className="flex flex-col items-center gap-3 text-muted">
            <Loader2 className="h-7 w-7 animate-spin text-gold" />
            Abrindo a sua comanda…
          </div>
        )}

        {estado.tipo === "confirmar" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void confirmar();
            }}
          >
            <p className="text-sm text-muted">Comanda</p>
            <p className="font-display text-7xl leading-none text-gold">{estado.numero}</p>
            <p className="mt-5 text-lg">Confirme que esta comanda é sua</p>
            <p className="mt-2 text-muted">O garçom já liberou esta comanda. Confirme os 4 últimos números do celular informado a ele para começar seu pedido.</p>
            <input
              autoFocus
              inputMode="numeric"
              autoComplete="off"
              aria-label="4 últimos números do celular"
              value={digitos}
              onChange={(e) => {
                setErroDigitos(null);
                setDigitos(e.target.value.replace(/\D/g, "").slice(0, 4));
              }}
              placeholder="0000"
              className="mx-auto mt-6 block h-16 w-44 rounded-[12px] border border-line bg-bg-soft text-center font-display text-4xl tracking-[0.3em] text-cream placeholder:text-subtle focus:border-gold focus:outline-none"
            />
            {erroDigitos && (
              <p role="alert" className="mt-3 text-sm text-red">
                {erroDigitos}
              </p>
            )}
            <Button type="submit" size="lg" block className="mt-6" loading={enviando} disabled={digitos.length !== 4}>
              Liberar pedidos
            </Button>
            <p className="mt-4 text-xs text-subtle">É só nesta primeira vez. Depois o cartão abre direto neste celular.</p>
          </form>
        )}

        {estado.tipo === "erro" && (
          <>
            <p className="font-display text-4xl">Não deu para abrir</p>
            <p className="mt-3 text-muted">{estado.msg}</p>
            <Button variant="secondary" className="mt-6" onClick={() => void verificar()}>
              Tentar de novo
            </Button>
          </>
        )}
      </div>
    </main>
  );
}
