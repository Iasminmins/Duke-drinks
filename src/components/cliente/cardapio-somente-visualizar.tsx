"use client";

import { useState } from "react";
import { CardapioLista } from "@/components/cliente/cardapio-lista";
import { ProdutoImagem } from "@/components/cliente/produto-imagem";
import { Dialog } from "@/components/ui/dialog";
import { formatBRL } from "@/lib/format";
import type { Adicional, Categoria, Produto } from "@/types";

export function CardapioSomenteVisualizar({
  categorias,
  produtos,
  adicionais,
  topoSticky = 64,
}: {
  categorias: Categoria[];
  produtos: Produto[];
  adicionais: Adicional[];
  topoSticky?: number;
}) {
  const [produto, setProduto] = useState<Produto | null>(null);
  const opcoes = produto ? adicionais.filter((item) => produto.adicionaisIds.includes(item.id)) : [];

  return (
    <>
      <CardapioLista categorias={categorias} produtos={produtos} somenteVisualizar topoSticky={topoSticky} onSelecionar={setProduto} />
      <Dialog open={!!produto} onClose={() => setProduto(null)} titulo={produto?.nome ?? "Produto"} largura="md">
        {produto && (
          <>
            <div className="-mx-5"><ProdutoImagem produto={produto} className="h-52 w-full sm:h-60" /></div>
            <div className="pt-4">
              <h2 className="font-display text-3xl leading-none">{produto.nome}</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">{produto.descricao || "Sem descrição cadastrada."}</p>
              <p className="mt-3 font-display text-2xl text-gold">{formatBRL(produto.preco)}{produto.unidade?.trim().toLowerCase() === "kg" ? "/kg" : ""}</p>
              {produto.esgotado && <p className="mt-2 text-sm font-semibold text-red">Esgotado</p>}
            </div>
            {opcoes.length > 0 && (
              <section className="mt-5">
                <h3 className="mb-2 text-sm font-semibold">Adicionais disponíveis</h3>
                <ul className="divide-y divide-line overflow-hidden rounded-card border border-line">
                  {opcoes.map((item) => <li key={item.id} className="flex justify-between gap-3 bg-surface px-3 py-2.5 text-sm"><span>{item.nome}</span><span className="text-muted">{item.preco > 0 ? `+ ${formatBRL(item.preco)}` : "grátis"}</span></li>)}
                </ul>
              </section>
            )}
          </>
        )}
      </Dialog>
    </>
  );
}
