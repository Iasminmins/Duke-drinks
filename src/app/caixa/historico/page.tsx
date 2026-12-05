"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { SkeletonLista } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { ComandaDetalhe } from "@/components/caixa/comanda-detalhe";
import { arquivarComandaHistorico, excluirComandaHistoricoPermanentemente, historicoComandas, restaurarComandaHistorico, type FiltroHistorico } from "@/services/comandas.service";
import { listarUsuarios } from "@/services/usuarios.service";
import { getEstabelecimento } from "@/services/config.service";
import { FORMA_LABEL, FORMAS } from "@/lib/labels";
import { formatBRL, formatDataHora } from "@/lib/format";
import { dataISOEmFuso, deslocarDataISO } from "@/lib/data";
import { toast } from "sonner";
import { mensagemErro } from "@/lib/errors";
import { useSession } from "@/stores/session";

const hojeISO = () => dataISOEmFuso();
const diasAtras = (n: number) => deslocarDataISO(hojeISO(), -n);

export default function HistoricoPage() {
  const podeExcluirPermanentemente = useSession((s) => s.usuario?.papel === "admin");
  const [f, setF] = useState<FiltroHistorico>({ de: diasAtras(6), ate: hojeISO() });
  const [aberta, setAberta] = useState<string | null>(null);
  const [escolherRemocao, setEscolherRemocao] = useState(false);
  const [confirmarExclusao, setConfirmarExclusao] = useState(false);
  const queryClient = useQueryClient();
  const q = useQuery({ queryKey: ["historico", f], queryFn: () => historicoComandas(f) });
  const usuariosQ = useQuery({ queryKey: ["usuarios"], queryFn: listarUsuarios });
  const estQ = useQuery({ queryKey: ["estabelecimento"], queryFn: getEstabelecimento });
  const nome = (id?: string) => usuariosQ.data?.find((u) => u.id === id)?.nome ?? "—";

  const resumo = useMemo(() => {
    const registros = q.data ?? [];
    const fechadas = registros.filter((c) => c.status === "fechada");
    const canceladas = registros.filter((c) => c.status === "cancelada");
    const porDia = new Map<string, { fechadas: number; canceladas: number; recebido: number; descontos: number }>();
    for (const c of registros) {
      const referencia = c.fechadaEm ?? c.abertaEm;
      const dia = dataISOEmFuso(new Date(referencia));
      const linha = porDia.get(dia) ?? { fechadas: 0, canceladas: 0, recebido: 0, descontos: 0 };
      if (c.status === "fechada") {
        linha.fechadas += 1;
        linha.recebido += c.totais.pago;
        linha.descontos += c.desconto;
      } else linha.canceladas += 1;
      porDia.set(dia, linha);
    }
    return {
      fechadas: fechadas.length,
      canceladas: canceladas.length,
      recebido: fechadas.reduce((s, c) => s + c.totais.pago, 0),
      descontos: fechadas.reduce((s, c) => s + c.desconto, 0),
      porDia: [...porDia.entries()].sort(([a], [b]) => b.localeCompare(a)),
    };
  }, [q.data]);
  const atual = q.data?.find((c) => c.id === aberta);
  const arquivar = useMutation({
    mutationFn: () => arquivarComandaHistorico(aberta!),
    onSuccess: async () => { setAberta(null); setEscolherRemocao(false); await queryClient.invalidateQueries({ queryKey: ["historico"] }); toast.success("Comanda arquivada; você pode restaurá-la depois"); },
    onError: (e) => toast.error(mensagemErro(e)),
  });
  const restaurar = useMutation({
    mutationFn: () => restaurarComandaHistorico(aberta!),
    onSuccess: async () => { setAberta(null); await queryClient.invalidateQueries({ queryKey: ["historico"] }); toast.success("Comanda restaurada ao histórico"); },
    onError: (e) => toast.error(mensagemErro(e)),
  });
  const excluirPermanentemente = useMutation({
    mutationFn: () => excluirComandaHistoricoPermanentemente(aberta!),
    onSuccess: async () => { setAberta(null); setConfirmarExclusao(false); await queryClient.invalidateQueries({ queryKey: ["historico"] }); toast.success("Comanda, itens e pagamentos foram excluídos permanentemente"); },
    onError: (e) => toast.error(mensagemErro(e)),
  });

  return (
    <div className="space-y-5">
      <Card className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-8">
        <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-6">
          <Button size="sm" variant="secondary" onClick={() => setF({ ...f, de: hojeISO(), ate: hojeISO() })}>Hoje</Button>
          <Button size="sm" variant="secondary" onClick={() => { const ontem = diasAtras(1); setF({ ...f, de: ontem, ate: ontem }); }}>Ontem</Button>
          <Button size="sm" variant="secondary" onClick={() => setF({ ...f, de: diasAtras(6), ate: hojeISO() })}>Últimos 7 dias</Button>
          <Button size="sm" variant="secondary" onClick={() => setF({ ...f, de: `${hojeISO().slice(0, 8)}01`, ate: hojeISO() })}>Este mês</Button>
        </div>
        <label className="text-xs text-muted sm:col-span-2 lg:col-span-2">
          Buscar comanda ou cliente
          <Input value={f.busca ?? ""} onChange={(e) => setF({ ...f, busca: e.target.value })} placeholder="Número, cliente ou observação" className="mt-1" />
        </label>
        <label className="text-xs text-muted">
          De
          <Input type="date" value={f.de ?? ""} onChange={(e) => setF({ ...f, de: e.target.value })} className="mt-1" />
        </label>
        <label className="text-xs text-muted">
          Até
          <Input type="date" value={f.ate ?? ""} onChange={(e) => setF({ ...f, ate: e.target.value })} className="mt-1" />
        </label>
        <label className="text-xs text-muted">
          Forma de pagamento
          <Select value={f.forma ?? ""} onChange={(e) => setF({ ...f, forma: e.target.value || undefined })} className="mt-1">
            <option value="">Todas</option>
            {FORMAS.map((x) => <option key={x} value={x}>{FORMA_LABEL[x]}</option>)}
          </Select>
        </label>
        <label className="text-xs text-muted">
          Operador
          <Select value={f.operadorId ?? ""} onChange={(e) => setF({ ...f, operadorId: e.target.value || undefined })} className="mt-1">
            <option value="">Todos</option>
            {usuariosQ.data?.filter((u) => u.papel === "caixa" || u.papel === "admin").map((u) => (
              <option key={u.id} value={u.id}>{u.nome}</option>
            ))}
          </Select>
        </label>
        <label className="text-xs text-muted">
          Registros
          <Select value={f.arquivadas ? "arquivadas" : "ativas"} onChange={(e) => setF({ ...f, arquivadas: e.target.value === "arquivadas" })} className="mt-1">
            <option value="ativas">No histórico</option>
            <option value="arquivadas">Arquivadas</option>
          </Select>
        </label>
        <div className="flex flex-col justify-end rounded-lg bg-bg-soft px-3 py-2">
          <span className="text-xs text-subtle">{resumo.fechadas} fechada(s) · {resumo.canceladas} cancelada(s)</span>
          <span className="font-display text-2xl text-gold">{formatBRL(resumo.recebido)}</span>
          <span className="text-xs text-muted">Recebido · descontos {formatBRL(resumo.descontos)}</span>
        </div>
      </Card>

      {q.data && q.data.length > 0 && <details className="rounded-card border border-line bg-surface p-4">
        <summary className="cursor-pointer font-semibold">Resumo por dia ({resumo.porDia.length})</summary>
        <div className="mt-3 divide-y divide-line">
          {resumo.porDia.map(([dia, r]) => {
            const [ano, mes, data] = dia.split("-");
            return <div key={dia} className="grid gap-1 py-3 text-sm sm:grid-cols-[1fr_auto_auto_auto] sm:items-center sm:gap-4">
              <b>{data}/{mes}/{ano}</b>
              <span>{r.fechadas} fechada(s) · {r.canceladas} cancelada(s)</span>
              <span className="text-gold">Descontos {formatBRL(r.descontos)}</span>
              <span className="font-semibold">Recebido {formatBRL(r.recebido)}</span>
            </div>;
          })}
        </div>
      </details>}

      {q.isLoading && <SkeletonLista />}
      {q.isError && <ErrorState onRetry={() => q.refetch()} />}
      {q.data && q.data.length === 0 && <EmptyState titulo="Nada no período" descricao="Ajuste os filtros para ver outras comandas." />}

      {q.data && q.data.length > 0 && (
        <>
          {/* desktop: tabela */}
          <Card className="hidden overflow-hidden md:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs uppercase tracking-wider text-subtle">
                  <th className="px-4 py-3 font-medium">Comanda</th>
                  <th className="px-4 py-3 font-medium">Abertura</th>
                  <th className="px-4 py-3 font-medium">Fechamento</th>
                  <th className="px-4 py-3 font-medium">Pagamentos</th>
                  <th className="px-4 py-3 font-medium">Operador</th>
                  <th className="px-4 py-3 font-medium">Atendimento</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {q.data.map((c) => (
                  <tr key={c.id} onClick={() => setAberta(c.id)} className="cursor-pointer hover:bg-surface-2">
                    <td className="px-4 py-3 font-display text-2xl text-gold">{c.numero}{c.clienteNome && <span className="block font-sans text-xs font-normal text-muted">{c.clienteNome}</span>}</td>
                    <td className="px-4 py-3 text-muted">{formatDataHora(c.abertaEm)}</td>
                    <td className="px-4 py-3 text-muted">{c.fechadaEm ? formatDataHora(c.fechadaEm) : "—"}</td>
                    <td className="px-4 py-3">
                      {[...new Set(c.pagamentos.filter((p) => !p.estornado).map((p) => FORMA_LABEL[p.forma]))].join(" + ") || "—"}
                    </td>
                    <td className="px-4 py-3 text-muted">{nome(c.fechadaPor)}</td>
                    <td className="px-4 py-3 text-muted">{c.tipoAtendimento === "delivery" ? "Delivery" : "Loja física"}{c.desconto > 0 && <span className="block text-xs text-gold">Desconto {formatBRL(c.desconto)}</span>}</td>
                    <td className="px-4 py-3"><StatusBadge tipo="comanda" status={c.status} /></td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatBRL(c.totais.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          {/* mobile: cards */}
          <ul className="space-y-2 md:hidden">
            {q.data.map((c) => (
              <li key={c.id}>
                <button onClick={() => setAberta(c.id)} className="flex w-full items-center gap-3 rounded-card border border-line bg-surface p-3 text-left">
                  <span className="font-display text-3xl text-gold">{c.numero}</span>
                  <span className="flex-1 text-xs text-muted">
                    <b className="block text-sm text-cream">{c.clienteNome || "Sem cliente"}</b>
                    {c.fechadaEm ? formatDataHora(c.fechadaEm) : "—"} · {nome(c.fechadaPor)} · {c.tipoAtendimento === "delivery" ? "Delivery" : "Loja física"}
                  </span>
                  <span className="font-semibold tabular-nums">{formatBRL(c.totais.total)}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      <Dialog open={!!atual && !escolherRemocao && !confirmarExclusao} onClose={() => setAberta(null)} titulo={`Comanda ${atual?.numero ?? ""}`} largura="xl" esconderTitulo rodape={atual && <div className="flex justify-end gap-2">
        {atual.arquivadaEm
          ? <><Button variant="secondary" loading={restaurar.isPending} onClick={() => restaurar.mutate()}>Restaurar ao histórico</Button>{podeExcluirPermanentemente && <Button variant="danger" onClick={() => setConfirmarExclusao(true)}>Excluir permanentemente</Button>}</>
          : <Button variant="danger" onClick={() => setEscolherRemocao(true)}>Excluir comanda</Button>}
        <Button variant="secondary" onClick={() => setAberta(null)}>Fechar</Button>
      </div>}>
        {atual && (
          <div className="-mx-5 -mb-5">
            <ComandaDetalhe comanda={atual} taxaPercent={estQ.data?.taxaServicoPadrao ?? 10} caixaAberto={false} somenteLeitura edicaoHistorico />
          </div>
        )}
      </Dialog>
      <Dialog
        open={escolherRemocao}
        onClose={() => setEscolherRemocao(false)}
        titulo={`Como deseja remover a comanda ${atual?.numero ?? ""}?`}
        descricao={podeExcluirPermanentemente ? "Arquivar tira do histórico padrão e permite restaurar. Excluir permanentemente apaga a comanda e seus pagamentos dos relatórios." : "Arquivar tira do histórico padrão e permite restaurar a comanda mais tarde."}
        rodape={<div className="flex flex-wrap justify-end gap-2"><Button variant="secondary" loading={arquivar.isPending} onClick={() => arquivar.mutate()}>Arquivar · permitir restaurar</Button>{podeExcluirPermanentemente && <Button variant="danger" disabled={arquivar.isPending} onClick={() => { setEscolherRemocao(false); setConfirmarExclusao(true); }}>Excluir permanentemente</Button>}</div>}
      >
        {podeExcluirPermanentemente && <p className="text-sm text-muted">A exclusão permanente também remove todos os itens e pagamentos desta comanda. Essa ação não pode ser desfeita e altera os totais dos relatórios e do caixa.</p>}
      </Dialog>
      <ConfirmDialog
        open={confirmarExclusao}
        onClose={() => setConfirmarExclusao(false)}
        onConfirm={() => excluirPermanentemente.mutate()}
        loading={excluirPermanentemente.isPending}
        perigo
        titulo={`Excluir comanda ${atual?.numero ?? ""} permanentemente?`}
        descricao="A comanda, os itens e os pagamentos serão apagados. Produtos do cardápio não serão removidos. Esta ação é irreversível."
        confirmar="Excluir permanentemente"
      />
    </div>
  );
}
