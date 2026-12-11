"use client";

import { useQuery } from "@tanstack/react-query";
import { Logo } from "@/components/brand/logo";
import { Coroa } from "@/components/brand/coroa";
import { useMarca } from "@/components/brand/marca";
import { useTema } from "@/components/brand/temas";
import { CardapioSomenteVisualizar } from "@/components/cliente/cardapio-somente-visualizar";
import { EmptyState, ErrorState } from "@/components/ui/empty-state";
import { Skeleton, SkeletonLista } from "@/components/ui/skeleton";
import { getCardapio, getCardapioPorSlug } from "@/services/cardapio.service";

export function CardapioMesa({ numero, slug }: { numero: number; slug?: string }) {
  const cardapioQ = useQuery({
    queryKey: ["cardapio-mesa", slug ?? null],
    queryFn: () => (slug ? getCardapioPorSlug(slug) : getCardapio()),
  });
  const marca = useMarca();
  const tema = useTema();
  const cardapio = cardapioQ.data;

  return (
    <main className="bg-pub min-h-dvh">
      <div className="mx-auto min-h-dvh max-w-[480px] border-line sm:border-x">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-bg/95 px-4 backdrop-blur">
          <Logo compacto />
          <div className="min-w-0 leading-tight">
            <p className="truncate text-[11px] uppercase tracking-widest text-subtle">{marca?.nome ?? "Cardápio"}</p>
            <p className="font-display text-xl leading-none text-gold">Mesa {numero}</p>
          </div>
        </header>
        <div className="px-4 pb-4 pt-5">
          <div className="flex items-center gap-2 text-gold">
            <Coroa className="h-3 w-5" />
            <span className="text-[11px] font-semibold uppercase tracking-[0.25em]">{tema?.selo || "Cardápio"}</span>
          </div>
          <h1 className="mt-1.5 font-display text-[28px] leading-[1.05] text-cream">Confira nosso cardápio</h1>
        </div>
        {cardapioQ.isLoading && <div className="space-y-4 px-4"><Skeleton className="h-11 w-full rounded-full" /><SkeletonLista linhas={5} /></div>}
        {cardapioQ.isError && <div className="px-4"><ErrorState mensagem="Não foi possível carregar o cardápio desta loja." onRetry={() => void cardapioQ.refetch()} /></div>}
        {cardapio && cardapio.produtos.length === 0 && <div className="px-4"><EmptyState compacto titulo="Cardápio em preparação" descricao="A equipe ainda não publicou produtos para esta loja." /></div>}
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
