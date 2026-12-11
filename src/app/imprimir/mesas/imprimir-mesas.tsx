"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { ArrowLeft, Printer } from "lucide-react";
import { useMarca } from "@/components/brand/marca";
import { RoleGuard } from "@/components/layout/role-guard";
import { EmptyState } from "@/components/ui/empty-state";
import { urlDoTenant } from "@/lib/host";
import { listarMesas } from "@/services/mesas.service";

export function ImprimirMesas({ numero, filtroInvalido }: { numero: number | null; filtroInvalido: boolean }) {
  const q = useQuery({ queryKey: ["mesas"], queryFn: listarMesas });
  const marca = useMarca();
  const [origem, setOrigem] = useState("");

  useEffect(() => {
    if (marca?.slug) setOrigem(urlDoTenant(marca.slug));
  }, [marca?.slug]);

  const mesas = useMemo(
    () => (q.data ?? []).filter((m) => m.ativa && (!numero || m.numero === numero)).sort((a, b) => a.numero - b.numero),
    [q.data, numero],
  );
  const titulo = numero ? `QR da Mesa ${numero}` : "QR Codes das mesas";

  return (
    <RoleGuard papeis={["admin"]}>
      <style>{`
        @page { size: A4; margin: 8mm; }
        @media print {
          html, body { background: #fff !important; }
          .folha-mesas { gap: 3mm !important; padding: 0 !important; }
        }
      `}</style>
      <div className="no-print sticky top-0 z-10 border-b border-line bg-bg-soft px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3">
          <Link href="/admin/mesas" className="flex h-10 items-center gap-1.5 text-sm text-muted hover:text-cream">
            <ArrowLeft className="h-4 w-4" /> Voltar às mesas
          </Link>
          <p className="flex-1 text-sm text-muted">{titulo} · {mesas.length} {mesas.length === 1 ? "mesa" : "mesas"}</p>
          <button
            onClick={() => window.print()}
            disabled={!mesas.length || !origem}
            className="flex h-11 items-center gap-2 rounded-[10px] bg-gold px-4 text-sm font-semibold text-bg disabled:opacity-50"
          >
            <Printer className="h-4 w-4" /> Imprimir
          </button>
        </div>
        <p className="mx-auto mt-2 max-w-5xl text-xs text-subtle">Cada QR abre o cardápio da loja em modo somente para consulta.</p>
      </div>
      {filtroInvalido && <EmptyState titulo="Mesa inválida" descricao="Volte à lista de mesas e abra novamente o QR desejado." />}
      {!filtroInvalido && q.isSuccess && mesas.length === 0 && (
        <EmptyState titulo={numero ? `Mesa ${numero} indisponível` : "Nenhuma mesa ativa"} descricao={numero ? "Confira se a mesa ainda está ativa." : "Ative uma mesa para gerar os QRs."} />
      )}
      {!origem && !q.isLoading && !filtroInvalido && <p className="mx-auto max-w-5xl px-4 py-5 text-sm text-muted">Não foi possível identificar o endereço público desta loja.</p>}
      {origem && !filtroInvalido && (
        <div className="folha-mesas mx-auto grid w-[194mm] grid-cols-3 gap-[3mm] py-6 print:py-0">
          {mesas.map((mesa) => (
            <article key={mesa.id} className="flex h-[88mm] break-inside-avoid flex-col items-center overflow-hidden border border-dashed border-[#9a9a9a] bg-white text-center text-[#111]">
              <div className="h-[3mm] w-full" style={{ background: marca?.cor ?? "#f5b800" }} />
              <p className="mt-[4mm] max-w-[56mm] truncate px-[2mm] font-display text-[6mm] uppercase leading-none">{marca?.nome ?? "Cardápio"}</p>
              <p className="mt-[3mm] text-[2.8mm] font-semibold uppercase tracking-[0.3em] text-[#555]">Cardápio</p>
              <p className="font-display text-[13mm] leading-none">Mesa {mesa.numero}</p>
              <div className="mt-[2mm] bg-white p-[1mm]">
                <QRCodeSVG
                  value={`${origem}/mesa/${mesa.numero}`}
                  size={142}
                  level="M"
                  marginSize={1}
                  bgColor="#ffffff"
                  fgColor="#111111"
                  title={`QR do cardápio da mesa ${mesa.numero}`}
                />
              </div>
              <p className="mt-[2mm] px-[3mm] text-[2.8mm] leading-tight">Aponte a câmera para consultar o cardápio.</p>
            </article>
          ))}
        </div>
      )}
    </RoleGuard>
  );
}
