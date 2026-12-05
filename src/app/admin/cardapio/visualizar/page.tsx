"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Eye, ImagePlus, Plus, Settings2, Tags } from "lucide-react";
import { CardapioSomenteVisualizar } from "@/components/cliente/cardapio-somente-visualizar";
import { Coroa } from "@/components/brand/coroa";
import { Logo } from "@/components/brand/logo";
import { useTema } from "@/components/brand/temas";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState } from "@/components/ui/empty-state";
import { Skeleton, SkeletonLista } from "@/components/ui/skeleton";
import { getCardapio } from "@/services/cardapio.service";
import { getEstabelecimento } from "@/services/config.service";

const EDICOES = [
  { href: "/admin/produtos", label: "Produtos e fotos", icon: ImagePlus },
  { href: "/admin/categorias", label: "Categorias", icon: Tags },
  { href: "/admin/adicionais", label: "Adicionais", icon: Plus },
  { href: "/admin/configuracoes", label: "Identidade da loja", icon: Settings2 },
];

export default function VisualizarCardapioPage() {
  const cardapioQ = useQuery({ queryKey: ["cardapio"], queryFn: getCardapio });
  const estabelecimentoQ = useQuery({ queryKey: ["estabelecimento"], queryFn: getEstabelecimento });
  const tema = useTema();

  if (cardapioQ.isLoading) {
    return <div className="mx-auto max-w-[480px] space-y-4"><Skeleton className="h-16" /><Skeleton className="h-28" /><SkeletonLista linhas={5} /></div>;
  }

  if (cardapioQ.isError || !cardapioQ.data) {
    return <div className="mx-auto max-w-[480px]"><ErrorState onRetry={() => void cardapioQ.refetch()} /></div>;
  }

  const cardapio = cardapioQ.data;
  return (
    <div className="space-y-5 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold text-gold"><Eye className="h-4 w-4" /> PRÉVIA DO CLIENTE</p>
          <h1 className="mt-1 font-display text-3xl">Visualizar cardápio</h1>
        </div>
        <Link href="/admin/areas"><Button variant="secondary"><ArrowLeft className="h-4 w-4" /> Voltar às áreas</Button></Link>
      </div>

      <Card className="border-gold/40 bg-gold-soft/30 p-4">
        <p className="font-semibold">Esta é uma prévia segura</p>
        <p className="mt-1 text-sm leading-5 text-muted">Confira fotos, descrições, preços e categorias como o cliente vê. Aqui não é possível adicionar itens, chamar o garçom ou enviar pedidos.</p>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {EDICOES.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className="flex min-h-10 items-center gap-2 rounded-lg border border-line bg-bg-soft px-2.5 py-2 text-xs font-medium text-cream transition-colors hover:border-gold/50 hover:bg-gold-soft sm:text-sm">
              <Icon className="h-4 w-4 shrink-0 text-gold" aria-hidden /> {label}
            </Link>
          ))}
        </div>
      </Card>

      <div className="mx-auto max-w-[480px] overflow-hidden rounded-2xl border border-line bg-pub shadow-sm">
        <header className="flex h-16 items-center gap-3 border-b border-line bg-bg/95 px-4">
          <Logo compacto />
          <div className="ml-auto text-right leading-tight">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-subtle">{tema?.selo || estabelecimentoQ.data?.horarioFuncionamento || "Cardápio"}</p>
            <p className="max-w-48 truncate text-xs text-muted">{estabelecimentoQ.data?.nome}</p>
          </div>
        </header>

        <div className="px-4 pb-4 pt-5">
          <div className="flex items-center gap-2 text-gold"><Coroa className="h-3 w-5" /><span className="text-[11px] font-semibold uppercase tracking-[0.25em]">{tema?.selo || estabelecimentoQ.data?.horarioFuncionamento || "Cardápio"}</span></div>
          <p className="mt-1.5 font-display text-[28px] leading-[1.05] text-cream">{estabelecimentoQ.data?.mensagemTopo || "Escolha, peça e acompanhe por aqui."}</p>
        </div>

        {cardapio.produtos.length === 0 ? (
          <div className="px-4 pb-8">
            <EmptyState compacto titulo="Seu cardápio está vazio" descricao="Cadastre e publique produtos para eles aparecerem aqui." />
            <Link href="/admin/produtos" className="mt-2 flex justify-center"><Button><ImagePlus className="h-4 w-4" /> Cadastrar produtos e fotos</Button></Link>
          </div>
        ) : (
          <CardapioSomenteVisualizar
            categorias={cardapio.categorias}
            produtos={cardapio.produtos}
            adicionais={cardapio.adicionais}
            topoSticky={80}
          />
        )}
      </div>

    </div>
  );
}
