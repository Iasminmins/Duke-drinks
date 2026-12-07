"use client";

import { useEffect, useRef } from "react";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Printer } from "lucide-react";
import { RoleGuard } from "@/components/layout/role-guard";
import { EmptyState } from "@/components/ui/empty-state";
import { listarComandasAtivas } from "@/services/mesas.service";
import { formatBRL, formatHora } from "@/lib/format";
import { totalItem } from "@/lib/calc";

const quantidade = (qtd: number, unidade?: string) => unidade?.toLowerCase() === "kg"
  ? `${Number(qtd).toLocaleString("pt-BR", { minimumFractionDigits: 3, maximumFractionDigits: 3 })} kg`
  : `${Number(qtd).toLocaleString("pt-BR", { maximumFractionDigits: 3 })}×`;

export default function ImprimirResumoComanda() {
  const { numero } = useParams<{ numero: string }>();
  const q = useQuery({ queryKey: ["comandas-ativas"], queryFn: listarComandasAtivas });
  const comanda = q.data?.find((item) => item.numero === Number(numero));
  const impresso = useRef(false);

  useEffect(() => {
    if (!comanda || impresso.current) return;
    impresso.current = true;
    const timer = window.setTimeout(() => window.print(), 250);
    return () => window.clearTimeout(timer);
  }, [comanda]);

  return (
    <RoleGuard papeis={["admin", "garcom", "caixa"]}>
      <style>{`
        @page { size: 80mm auto; margin: 3mm; }
        .resumo-comanda { box-sizing: border-box; width: 74mm; margin: 8mm auto; padding: 0; color: #111; background: #fff; font: 11px/1.35 Arial, sans-serif; }
        .resumo-comanda h1 { margin: 0; font-size: 18px; text-align: center; }
        .resumo-comanda p { margin: 2mm 0; }
        .resumo-linha { display: flex; justify-content: space-between; gap: 3mm; }
        .resumo-divisor { border: 0; border-top: 1px dashed #555; margin: 2.5mm 0; }
        .resumo-item { margin: 2mm 0; }
        .resumo-secundario { color: #444; font-size: 10px; }
        @media print { .resumo-comanda { margin: 0; } }
      `}</style>

      <div className="no-print sticky top-0 z-10 flex items-center gap-3 border-b border-line bg-bg-soft px-4 py-3">
        <p className="flex-1 text-sm text-muted">Resumo da comanda {numero}</p>
        <button onClick={() => window.print()} disabled={!comanda} className="flex h-11 items-center gap-2 rounded-[10px] bg-gold px-4 text-sm font-semibold text-bg disabled:opacity-50">
          <Printer className="h-4 w-4" /> Imprimir resumo
        </button>
      </div>

      {q.isSuccess && !comanda && <EmptyState titulo="Comanda não encontrada" descricao="Ela pode já ter sido paga ou cancelada." />}
      {comanda && (
        <main className="resumo-comanda" aria-label={`Resumo da comanda ${comanda.numero}`}>
          <h1>RESUMO DA COMANDA</h1>
          <hr className="resumo-divisor" />
          <p><b>Comanda {comanda.numero}</b></p>
          {comanda.clienteNome && <p>Cliente: {comanda.clienteNome}</p>}
          {comanda.mesaNumero && <p>Mesa: {comanda.mesaNumero}</p>}
          <p>Aberta: {new Date(comanda.abertaEm).toLocaleString("pt-BR")}</p>
          <hr className="resumo-divisor" />

          {comanda.pedidos.flatMap((pedido) => {
            const itens = pedido.itens.filter((item) => item.status !== "cancelado");
            if (!itens.length) return [];
            return [
              <section key={pedido.id}>
                <p className="resumo-secundario"><b>Pedido #{pedido.numero}</b> · {formatHora(pedido.criadoEm)}</p>
                {itens.map((item) => (
                  <div className="resumo-item" key={item.id}>
                    <div className="resumo-linha"><span>{quantidade(item.quantidade, item.unidade)} {item.nome}</span><b>{formatBRL(totalItem(item))}</b></div>
                    {item.adicionais.length > 0 && <p className="resumo-secundario">Adicionais: {item.adicionais.map((adicional) => adicional.nome).join(", ")}</p>}
                    {item.observacao && <p className="resumo-secundario">Obs.: {item.observacao}</p>}
                  </div>
                ))}
              </section>,
            ];
          })}

          <hr className="resumo-divisor" />
          <div className="resumo-linha"><span>Subtotal</span><span>{formatBRL(comanda.totais.subtotal)}</span></div>
          {comanda.totais.taxaServico > 0 && <div className="resumo-linha"><span>Taxa de serviço</span><span>{formatBRL(comanda.totais.taxaServico)}</span></div>}
          {comanda.totais.desconto > 0 && <div className="resumo-linha"><span>Desconto</span><span>− {formatBRL(comanda.totais.desconto)}</span></div>}
          <hr className="resumo-divisor" />
          <div className="resumo-linha"><b>TOTAL</b><b>{formatBRL(comanda.totais.total)}</b></div>
          {comanda.totais.pago > 0 && <>
            <div className="resumo-linha"><span>Pago</span><span>{formatBRL(comanda.totais.pago)}</span></div>
            <div className="resumo-linha"><b>Restante</b><b>{formatBRL(comanda.totais.restante)}</b></div>
          </>}
          <hr className="resumo-divisor" />
          <p style={{ textAlign: "center" }}>Obrigado pela preferência!</p>
        </main>
      )}
    </RoleGuard>
  );
}
