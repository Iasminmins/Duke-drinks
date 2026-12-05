"use client";

import { useMemo, useState } from "react";
import { Search, UserRound } from "lucide-react";
import { Input } from "@/components/ui/input";
import type { ClienteDelivery } from "@/services/pedidos.service";

export function BuscaCliente({
  clientes,
  onSelecionar,
  rotulo = "Buscar cliente cadastrado",
}: {
  clientes: ClienteDelivery[];
  onSelecionar: (cliente: ClienteDelivery) => void;
  rotulo?: string;
}) {
  const [busca, setBusca] = useState("");
  const [aberto, setAberto] = useState(false);
  const resultados = useMemo(() => {
    const termo = busca.trim().toLocaleLowerCase("pt-BR");
    if (!termo) return [];
    return clientes
      .filter((cliente) => `${cliente.nome} ${cliente.celular} ${cliente.endereco}`.toLocaleLowerCase("pt-BR").includes(termo))
      .slice(0, 6);
  }, [busca, clientes]);

  return <div className="relative">
    <label className="mb-1.5 block text-sm font-medium">{rotulo}</label>
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
      <Input
        value={busca}
        onChange={(e) => { setBusca(e.target.value); setAberto(true); }}
        onFocus={() => setAberto(true)}
        onBlur={() => window.setTimeout(() => setAberto(false), 120)}
        placeholder="Nome ou celular"
        autoComplete="off"
        className="pl-9"
        aria-label={rotulo}
        aria-expanded={aberto && !!busca.trim()}
      />
    </div>
    {aberto && busca.trim() && <div className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-line bg-surface p-1 shadow-lg" role="listbox">
      {resultados.length ? resultados.map((cliente) => <button
        key={cliente.id}
        type="button"
        role="option"
        aria-selected="false"
        className="flex w-full items-start gap-2 rounded-md px-3 py-2 text-left hover:bg-bg-soft"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => { onSelecionar(cliente); setBusca(""); setAberto(false); }}
      >
        <UserRound className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
        <span className="min-w-0"><b className="block truncate text-sm">{cliente.nome}</b><span className="block truncate text-xs text-muted">{cliente.celular}{cliente.endereco ? ` · ${cliente.endereco}` : ""}</span></span>
      </button>) : <p className="px-3 py-2 text-sm text-muted">Nenhum cliente encontrado.</p>}
    </div>}
  </div>;
}
