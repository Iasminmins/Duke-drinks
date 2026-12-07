"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { Printer } from "lucide-react";
import { RoleGuard } from "@/components/layout/role-guard";
import { Coroa } from "@/components/brand/coroa";
import { useMarca } from "@/components/brand/marca";
import { EmptyState } from "@/components/ui/empty-state";
import { listarCartoesImpressao } from "@/services/mesas.service";

/** Cartão físico com QR fixo para imprimir individualmente. */
export default function ImprimirComanda() {
  const { numero } = useParams<{ numero: string }>();
  const q = useQuery({ queryKey: ["cartoes-impressao"], queryFn: listarCartoesImpressao });
  const c = q.data?.find((x) => x.numero === Number(numero));
  const marca = useMarca();
  const [origem, setOrigem] = useState("");

  useEffect(() => setOrigem(window.location.origin), []);

  return (
    <RoleGuard papeis={["admin"]}>
      <style>{`@page { size: 80mm auto; margin: 4mm; } @media print { .cartao { background: #fff !important; } }`}</style>
      <div className="no-print sticky top-0 z-10 flex items-center gap-3 border-b border-line bg-bg-soft px-6 py-3">
        <p className="flex-1 text-sm text-muted">Cartão com QR fixo {numero}</p>
        <button onClick={() => window.print()} disabled={!c || !origem} className="flex h-11 items-center gap-2 rounded-[10px] bg-gold px-4 text-sm font-semibold text-bg disabled:opacity-50">
          <Printer className="h-4 w-4" /> Imprimir
        </button>
      </div>
      {q.isSuccess && !c && <EmptyState titulo="Cartão não encontrado" descricao="Confira se este número de cartão ainda está cadastrado." />}
      {c && origem && (
        <div className="cartao mx-auto my-6 flex w-[72mm] flex-col items-center gap-[3mm] rounded-[4mm] border-2 border-gold bg-[#0f0f10] p-[5mm] text-center print:my-0">
          <div className="flex flex-col items-center leading-none">
            <Coroa className="h-[4mm] w-[6mm] text-gold" />
            <span className="max-w-[60mm] truncate font-display text-[9mm] uppercase text-[#f5ecd7]">
              {(marca?.nome ?? "").split(/\s*[|·–-]\s*/)[0]}
            </span>
          </div>
          <p className="font-display text-[14mm] leading-none text-gold">{c.numero}</p>
          {c.clienteNome && <p className="text-[4mm] text-[#f5ecd7]">{c.clienteNome}</p>}
          <div className="rounded-[2mm] bg-white p-[2mm]">
            <QRCodeSVG value={`${origem}/k/${c.token}`} size={170} level="M" marginSize={1} title={`QR do cartão ${c.numero}`} />
          </div>
          <p className="text-[3mm] text-[#f5ecd7]">Aponte a câmera para ver o cardápio e pedir.</p>
          <p className="text-[2.6mm] text-[#f5ecd7]/70">Guarde este cartão: ele é a sua comanda.</p>
        </div>
      )}
    </RoleGuard>
  );
}
