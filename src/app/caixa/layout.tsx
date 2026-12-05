"use client";

import { useQuery } from "@tanstack/react-query";
import { ClipboardList, History, Wallet, ScanBarcode, ConciergeBell } from "lucide-react";
import { RoleGuard } from "@/components/layout/role-guard";
import { PainelShell, type ItemNav } from "@/components/layout/painel-shell";
import { Badge } from "@/components/ui/badge";
import { getCaixaAberto } from "@/services/caixa.service";
import { useSession } from "@/stores/session";

const NAV: ItemNav[] = [
  { href: "/caixa", label: "Operação", icon: ConciergeBell, somenteGrupo: true },
  { href: "/caixa/balcao", label: "Caixa de balcão", icon: ScanBarcode, modulo: "balcao" },
  { href: "/caixa", label: "Comandas", icon: ClipboardList, exato: true },
  { href: "/caixa/dia", label: "Caixa do dia", icon: Wallet },
  { href: "/caixa/historico", label: "Histórico", icon: History },
];
const MIGALHAS = { "/caixa": "Comandas", "/caixa/balcao": "Balcão", "/caixa/dia": "Caixa do dia", "/caixa/historico": "Histórico" };

function StatusCaixa() {
  const q = useQuery({ queryKey: ["caixa-aberto"], queryFn: getCaixaAberto });
  if (q.isLoading) return null;
  return q.data
    ? <Badge tom="ok" aria-label="Caixa aberto"><span aria-hidden="true">●</span><span className="hidden sm:inline">Caixa aberto</span></Badge>
    : <Badge tom="red" aria-label="Caixa fechado"><span aria-hidden="true">●</span><span className="hidden sm:inline">Caixa fechado</span></Badge>;
}

export default function CaixaLayout({ children }: { children: React.ReactNode }) {
  const usuario = useSession((s) => s.usuario);
  return (
    <RoleGuard papeis={["caixa"]}>
      {usuario?.papel === "admin" ? children : (
        <PainelShell nav={NAV} titulo="Caixa" migalhas={MIGALHAS} recolhivel extraHeader={<StatusCaixa />}>
          {children}
        </PainelShell>
      )}
    </RoleGuard>
  );
}
