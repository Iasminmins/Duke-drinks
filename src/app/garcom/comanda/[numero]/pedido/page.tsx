"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Minus, Plus, Send } from "lucide-react";
import { CardapioLista } from "@/components/cliente/cardapio-lista";
import { ProdutoSheet, type EscolhaProduto } from "@/components/cliente/produto-sheet";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { SkeletonLista } from "@/components/ui/skeleton";
import { getCardapio } from "@/services/cardapio.service";
import { getEstabelecimento } from "@/services/config.service";
import { listarComandasAtivas } from "@/services/mesas.service";
import { criarPedido } from "@/services/pedidos.service";
import { Tabs } from "@/components/ui/tabs";
import { formatBRL } from "@/lib/format";
import { mensagemErro } from "@/lib/errors";
import { round2, uid } from "@/lib/utils";
import type { Produto } from "@/types";

type Linha = EscolhaProduto & { id: string };
const valor = (l: Linha, canal: "loja_fisica" | "delivery") => round2(((canal === "delivery" ? l.produto.precoDelivery ?? l.produto.preco : l.produto.preco) + l.adicionais.reduce((s, a) => s + a.preco, 0)) * l.quantidade);

export default function LancarPedido() {
  const { numero } = useParams<{ numero: string }>();
  const router = useRouter();
  const [produto, setProduto] = useState<Produto | null>(null);
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [revisar, setRevisar] = useState(false);
  const [canal, setCanal] = useState<"loja_fisica" | "delivery">("loja_fisica");

  const cardapioQ = useQuery({ queryKey: ["cardapio"], queryFn: getCardapio });
  const estQ = useQuery({ queryKey: ["estabelecimento"], queryFn: getEstabelecimento });
  const ativasQ = useQuery({ queryKey: ["comandas-ativas"], queryFn: listarComandasAtivas });
  const comanda = ativasQ.data?.find((c) => c.numero === Number(numero));
  const temPrecoDelivery = cardapioQ.data?.produtos.some((p) => p.precoDelivery != null) ?? false;

  const enviar = useMutation({
    mutationFn: () =>
      criarPedido({
        comandaId: comanda!.id,
        origem: "garcom",
        canal,
        itens: linhas.map((l) => ({
          produtoId: l.produto.id,
          quantidade: l.quantidade,
          adicionaisIds: l.adicionais.map((a) => a.id),
          observacao: l.observacao,
        })),
      }),
    onSuccess: (p) => {
      toast.success(`Pedido #${p.numero} enviado para produção`);
      router.push(`/garcom/comanda/${numero}`);
    },
    onError: (e) => toast.error(mensagemErro(e)),
  });

  if (cardapioQ.isLoading || ativasQ.isLoading || estQ.isLoading) return <SkeletonLista />;
  if (!comanda) {
    return <p className="py-10 text-center text-muted">Esta comanda não está aberta.</p>;
  }

  const qtd = linhas.reduce((s, l) => s + l.quantidade, 0);
  const total = round2(linhas.reduce((s, l) => s + valor(l, canal), 0));

  return (
    <div className="-mx-4 -mt-5">
      <div className="flex items-center gap-3 px-4 py-4">
        <button onClick={() => router.back()} aria-label="Voltar" className="grid h-11 w-11 place-items-center rounded-full border border-line">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="leading-tight">
          <h1 className="font-display text-3xl">Pedido · Comanda {numero}</h1>
          {comanda.clienteNome && <p className="text-sm text-gold">Comanda de {comanda.clienteNome}</p>}
        </div>
      </div>
      {estQ.data?.modulos?.delivery === true && temPrecoDelivery && <div className="px-4 pb-3"><Tabs valor={canal} onChange={setCanal} opcoes={[{ valor: "loja_fisica", label: "Loja física" }, { valor: "delivery", label: "Delivery" }]} /><p className="mt-1.5 text-xs text-muted">No modo Delivery, os produtos usam o preço delivery cadastrado; os demais mantêm o preço da loja.</p></div>}
      <CardapioLista
        categorias={cardapioQ.data!.categorias}
        produtos={cardapioQ.data!.produtos.map((p) => ({ ...p, preco: canal === "delivery" ? p.precoDelivery ?? p.preco : p.preco }))}
        onSelecionar={(p) => setProduto(cardapioQ.data!.produtos.find((original) => original.id === p.id) ?? p)}
        topoSticky={64}
      />

      {qtd > 0 && (
        <div className="fixed inset-x-0 bottom-[calc(72px+env(safe-area-inset-bottom))] z-30 mx-auto max-w-3xl px-4 pb-3">
          <button onClick={() => setRevisar(true)} className="flex h-14 w-full items-center gap-3 rounded-2xl bg-gold px-4 font-semibold text-bg shadow-xl">
            <span className="grid h-8 min-w-8 place-items-center rounded-full bg-bg px-2 text-sm text-gold">{qtd}</span>
            Revisar e enviar
            <span className="ml-auto font-display text-2xl">{formatBRL(total)}</span>
          </button>
        </div>
      )}

      <ProdutoSheet
        produto={produto ? { ...produto, preco: canal === "delivery" ? produto.precoDelivery ?? produto.preco : produto.preco } : null}
        precoLabel={canal === "delivery" ? "Preço de delivery" : "Preço de loja física"}
        adicionais={cardapioQ.data!.adicionais}
        onClose={() => setProduto(null)}
        onAdd={(e) => {
          setLinhas((ls) => [...ls, { ...e, produto: produto!, id: uid() }]);
          setProduto(null);
        }}
      />

      <Dialog
        open={revisar}
        onClose={() => setRevisar(false)}
        titulo={`Pedido da comanda ${numero}${comanda.clienteNome ? ` · ${comanda.clienteNome}` : ""}`}
        rodape={
          <Button size="lg" block loading={enviar.isPending} disabled={!linhas.length} onClick={() => enviar.mutate()}>
            <Send className="h-5 w-5" /> Enviar · {formatBRL(total)}
          </Button>
        }
      >
        <ul className="divide-y divide-line">
          {linhas.map((l) => (
            <li key={l.id} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{l.produto.nome}</p>
                {l.adicionais.length > 0 && <p className="text-xs text-muted">+ {l.adicionais.map((a) => a.nome).join(", ")}</p>}
                {l.observacao && <p className="text-xs text-gold">“{l.observacao}”</p>}
              </div>
              {l.produto.unidade?.trim().toLowerCase() === "kg" ? (
                <label className="flex items-center gap-1 rounded-full border border-line px-2">
                  <input aria-label={`Peso de ${l.produto.nome} em kg`} type="number" min="0.001" max="50" step="0.001" value={l.quantidade}
                    onChange={(e) => setLinhas((ls) => ls.map((x) => x.id === l.id ? { ...x, quantidade: Number(e.target.value) } : x))}
                    className="w-20 bg-transparent py-2 text-center text-sm tabular-nums outline-none" />
                  <span className="text-xs text-muted">kg</span>
                </label>
              ) : <div className="flex items-center rounded-full border border-line">
                <button
                  aria-label="Diminuir"
                  className="grid h-9 w-9 place-items-center"
                  onClick={() => setLinhas((ls) => ls.map((x) => (x.id === l.id ? { ...x, quantidade: x.quantidade - 1 } : x)).filter((x) => x.quantidade > 0))}
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-6 text-center text-sm tabular-nums">{l.quantidade}</span>
                <button
                  aria-label="Aumentar"
                  className="grid h-9 w-9 place-items-center"
                  onClick={() => setLinhas((ls) => ls.map((x) => (x.id === l.id ? { ...x, quantidade: x.quantidade + 1 } : x)))}
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>}
              <span className="w-20 text-right text-sm tabular-nums">{formatBRL(valor(l, canal))}</span>
            </li>
          ))}
        </ul>
      </Dialog>
    </div>
  );
}
