"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Beer, ClipboardCheck, ClipboardList, Receipt, TrendingUp, ScanBarcode, Truck, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState, EmptyState } from "@/components/ui/empty-state";
import { getResumoDashboard, getResumoDrinks } from "@/services/relatorios.service";
import { maisVendidosDelivery } from "@/services/pedidos.service";
import { FORMA_LABEL } from "@/lib/labels";
import { formatBRL } from "@/lib/format";
import { Suspense } from "react";
import { PrimeirosPassos } from "@/components/admin/primeiros-passos";
import { getEstabelecimento, getTipoNegocio } from "@/services/config.service";

const hojeSP = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
const shiftDate = (date: string, days: number) => { const d = new Date(`${date}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };
function intervalo(modo: "dia" | "semana" | "mes" | "ano", referencia: string): [string, string] {
  const d = new Date(`${referencia}T00:00:00Z`);
  if (modo === "dia") return [referencia, referencia];
  if (modo === "ano") return [`${referencia.slice(0, 4)}-01-01`, `${referencia.slice(0, 4)}-12-31`];
  if (modo === "mes") return [`${referencia.slice(0, 7)}-01`, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).toISOString().slice(0, 10)];
  const inicio = shiftDate(referencia, -((d.getUTCDay() + 6) % 7));
  return [inicio, shiftDate(inicio, 6)];
}

export default function Dashboard() {
  const [modo, setModo] = useState<"dia" | "semana" | "mes" | "ano">("mes");
  const [referencia, setReferencia] = useState(hojeSP());
  const [aba, setAba] = useState<"geral" | "delivery" | "drinks">("geral");
  const [de, ate] = intervalo(modo, referencia || hojeSP());
  const q = useQuery({ queryKey: ["dashboard", de, ate, modo], queryFn: () => getResumoDashboard(de, ate, modo) });
  const drinksQ = useQuery({ queryKey: ["dashboard-drinks", de, ate, modo], queryFn: () => getResumoDrinks(de, ate, modo) });
  const estQ = useQuery({ queryKey: ["estabelecimento"], queryFn: getEstabelecimento });
  const tipoQ = useQuery({ queryKey: ["tipo-negocio"], queryFn: getTipoNegocio });
  const deliveryAtivo = !!estQ.data && estQ.data.modulos?.delivery === true;
  const drinksAtivo = tipoQ.data === "bar" || drinksQ.data?.categoriaDisponivel === true;
  const deliveryQ = useQuery({ queryKey: ["dashboard-delivery-mais-vendidos", de, ate], queryFn: () => maisVendidosDelivery(de, ate), enabled: deliveryAtivo });
  useEffect(() => {
    if ((!deliveryAtivo && aba === "delivery") || (!drinksAtivo && aba === "drinks")) setAba("geral");
  }, [deliveryAtivo, drinksAtivo, aba]);

  if (q.isError) return <ErrorState onRetry={() => q.refetch()} />;
  const d = q.data;
  const maxVendido = Math.max(1, ...(d?.maisVendidos.map((m) => m.quantidade) ?? [1]));
  const totalForma = d?.porForma.reduce((s, f) => s + f.total, 0) || 1;
  const totalItens = d?.itensPorPeriodoProduto.reduce((s, item) => s + item.quantidade, 0) ?? 0;
  const totaisPorProduto = d?.itensPorPeriodoProduto.reduce<Record<string, number>>((totais, item) => {
    totais[item.produto] = (totais[item.produto] ?? 0) + item.quantidade;
    return totais;
  }, {});
  const produtosDestaque = Object.entries(totaisPorProduto ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([nome]) => nome);
  const seriesProdutos = [...produtosDestaque, ...(Object.keys(totaisPorProduto ?? {}).length > produtosDestaque.length ? ["Outros produtos"] : [])];
  const itensAgrupados = d?.itensPorPeriodoProduto.reduce<Record<string, { periodo: string; [produto: string]: number | string }>>((grupos, item) => {
    grupos[item.periodo] ??= { periodo: item.periodo };
    const produto = produtosDestaque.includes(item.produto) ? item.produto : "Outros produtos";
    grupos[item.periodo][produto] = Number(grupos[item.periodo][produto] ?? 0) + item.quantidade;
    return grupos;
  }, {});

  return (
    <div className="space-y-6">
      <Suspense>
        <PrimeirosPassos />
      </Suspense>
      {estQ.data?.modulos?.balcao && <Link href="/caixa/balcao" className="flex min-h-14 items-center gap-3 rounded-card border border-gold/50 bg-gold-soft px-4 py-3 font-semibold text-cream transition-colors hover:bg-gold/20"><ScanBarcode className="h-5 w-5 shrink-0 text-gold" /><span className="min-w-0 flex-1">Abrir Caixa de balcão</span><span className="hidden shrink-0 text-sm text-muted sm:inline">Bipar produto e registrar venda →</span></Link>}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="text-sm text-muted">Vendas por período</p><div className="mt-3 inline-flex rounded-xl border border-line bg-surface p-1" role="tablist" aria-label="Visão do dashboard">
          <button role="tab" aria-selected={aba === "geral"} onClick={() => setAba("geral")} className={`rounded-lg px-4 py-2 text-sm ${aba === "geral" ? "bg-gold-soft font-semibold text-gold" : "text-muted"}`}>Visão geral</button>
          {deliveryAtivo && <button role="tab" aria-selected={aba === "delivery"} onClick={() => setAba("delivery")} className={`rounded-lg px-4 py-2 text-sm ${aba === "delivery" ? "bg-gold-soft font-semibold text-gold" : "text-muted"}`}>Delivery</button>}
          {drinksAtivo && <button role="tab" aria-selected={aba === "drinks"} onClick={() => setAba("drinks")} className={`rounded-lg px-4 py-2 text-sm ${aba === "drinks" ? "bg-gold-soft font-semibold text-gold" : "text-muted"}`}>Drinks</button>}
        </div></div>
        <div className="grid w-full gap-3 sm:w-auto sm:grid-cols-3">
          <Field label="Período"><Select value={modo} onChange={(e) => setModo(e.target.value as "dia" | "semana" | "mes" | "ano")}><option value="dia">Dia</option><option value="semana">Semana</option><option value="mes">Mês</option><option value="ano">Ano</option></Select></Field>
          <Field label={modo === "ano" ? "Ano de referência" : "Data de referência"}><Input type={modo === "ano" ? "number" : "date"} min={modo === "ano" ? "2000" : undefined} max={modo === "ano" ? "2100" : undefined} value={modo === "ano" ? referencia.slice(0, 4) : referencia} onChange={(e) => setReferencia(modo === "ano" ? `${e.target.value || hojeSP().slice(0, 4)}-01-01` : e.target.value)} /></Field>
          <div className="self-end pb-2 text-xs text-muted">{de.split("-").reverse().join("/")} – {ate.split("-").reverse().join("/")}</div>
        </div>
      </div>
      {aba === "geral" && <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Kpi icon={TrendingUp} label="Faturamento do período" valor={d && formatBRL(d.faturamentoDia)} destaque />
        <Kpi icon={Receipt} label="Ticket médio" valor={d && formatBRL(d.ticketMedio)} />
        <Kpi icon={ClipboardList} label="Itens vendidos" valor={d && totalItens.toLocaleString("pt-BR", { maximumFractionDigits: 3 })} />
        <Kpi icon={ClipboardCheck} label="Comandas fechadas" valor={d && String(d.comandasFechadas)} />
        <Kpi icon={ClipboardList} label="Comandas abertas agora" valor={d && String(d.comandasAbertas)} />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader><CardTitle>{modo === "ano" ? "Faturamento por mês" : "Faturamento por dia"}</CardTitle></CardHeader>
          <div className="h-72 p-4">
            {!d ? (
              <Skeleton className="h-full w-full" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={d.porHora} margin={{ left: 0, right: 8, top: 8 }}>
                  <CartesianGrid vertical={false} stroke="var(--color-line)" strokeDasharray="3 3" />
                  <XAxis dataKey="hora" interval={modo === "mes" ? 4 : 0} tick={{ fill: "var(--color-muted)", fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis
                    tick={{ fill: "var(--color-muted)", fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                    width={60}
                    tickFormatter={(v) => `R$ ${v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v}`}
                  />
                  <Tooltip
                    cursor={{ fill: "var(--color-gold-soft)" }}
                    contentStyle={{ background: "var(--color-bg-soft)", border: "1px solid var(--color-line)", borderRadius: 10, color: "var(--color-cream)" }}
                    formatter={(v) => [formatBRL(Number(v)), "Faturamento"]}
                  />
                  <Bar dataKey="total" fill="var(--color-gold)" radius={[6, 6, 0, 0]} maxBarSize={44} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader><CardTitle>Por forma de pagamento</CardTitle></CardHeader>
          <div className="space-y-4 p-4">
            {!d && <Skeleton className="h-40 w-full" />}
            {d?.porForma.length === 0 && <p className="text-sm text-subtle">Sem pagamentos no período.</p>}
            {d?.porForma.map((f) => (
              <div key={f.forma}>
                <div className="flex justify-between text-sm">
                  <span>{FORMA_LABEL[f.forma]}</span>
                  <span className="tabular-nums text-muted">{formatBRL(f.total)} · {Math.round((f.total / totalForma) * 100)}%</span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-2">
                  <div className="h-full rounded-full bg-red" style={{ width: `${(f.total / totalForma) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>{modo === "ano" ? "Produtos vendidos por mês" : "Produtos vendidos por dia"}</CardTitle></CardHeader>
        <div className="h-80 p-4">
          {!d ? <Skeleton className="h-full w-full" /> : seriesProdutos.length === 0 ? <EmptyState compacto titulo="Sem produtos vendidos no período" /> : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={Object.values(itensAgrupados ?? {})} margin={{ left: 0, right: 8, top: 8 }}>
                <CartesianGrid vertical={false} stroke="var(--color-line)" strokeDasharray="3 3" />
                <XAxis dataKey="periodo" interval={modo === "mes" ? 4 : 0} tick={{ fill: "var(--color-muted)", fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "var(--color-muted)", fontSize: 12 }} axisLine={false} tickLine={false} allowDecimals />
                <Tooltip cursor={{ fill: "var(--color-gold-soft)" }} contentStyle={{ background: "var(--color-bg-soft)", border: "1px solid var(--color-line)", borderRadius: 10, color: "var(--color-cream)" }} formatter={(v, name) => [Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 3 }), name]} />
                <Legend />
                {seriesProdutos.map((produto, i) => <Bar key={produto} dataKey={produto} stackId="itens" fill={["var(--color-gold)", "#c8102e", "#557c61", "#596579", "#b47741", "#8290a3"][i % 6]} radius={i === seriesProdutos.length - 1 ? [4, 4, 0, 0] : undefined} />)}
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </Card>

      <Card>
        <CardHeader><CardTitle>Produtos mais vendidos</CardTitle></CardHeader>
        {!d ? (
          <div className="p-4"><Skeleton className="h-48 w-full" /></div>
        ) : d.maisVendidos.length === 0 ? (
          <EmptyState compacto titulo="Sem vendas ainda" />
        ) : (
          <ol className="divide-y divide-line">
            {d.maisVendidos.map((m, i) => (
              <li key={m.nome} className="flex items-center gap-4 px-4 py-3">
                <span className="w-6 font-display text-2xl text-gold">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{m.nome}</p>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-2">
                    <div className="h-full rounded-full bg-gold" style={{ width: `${(m.quantidade / maxVendido) * 100}%` }} />
                  </div>
                </div>
                <span className="w-16 text-right text-sm tabular-nums text-muted">{m.quantidade} un.</span>
                <span className="w-24 text-right text-sm font-semibold tabular-nums">{formatBRL(m.total)}</span>
              </li>
            ))}
          </ol>
        )}
      </Card>
      </>}
      {aba === "delivery" && deliveryAtivo && <>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <Kpi icon={Truck} label="Pedidos de delivery" valor={d && String(d.pedidosDelivery)} destaque />
          <Kpi icon={TrendingUp} label="Faturamento do delivery" valor={d && formatBRL(d.faturamentoDelivery)} />
          <Kpi icon={Receipt} label="Participação no faturamento" valor={d && `${d.faturamentoDia > 0 ? Math.round((d.faturamentoDelivery / d.faturamentoDia) * 100) : 0}%`} />
        </div>
        <Card>
          <CardHeader><CardTitle>Mais vendidos no Delivery</CardTitle></CardHeader>
          {deliveryQ.isLoading ? <div className="p-5 text-sm text-muted">Carregando vendas do delivery…</div> : deliveryQ.isError ? <div className="p-4"><ErrorState onRetry={() => deliveryQ.refetch()} /></div> : !deliveryQ.data?.length ? <EmptyState compacto titulo="Sem vendas de delivery no período" /> : <ol className="divide-y divide-line">{deliveryQ.data.map((p, i) => <li key={`${p.nome}-${p.unidade ?? ""}`} className="flex items-center gap-3 p-4"><span className="font-display text-2xl text-gold">{i + 1}</span><b className="flex-1">{p.nome}</b><span className="text-sm text-muted">{p.unidade?.toLowerCase() === "kg" ? `${p.quantidade.toLocaleString("pt-BR", { minimumFractionDigits: 3 })} kg` : `${p.quantidade} vendidos`}</span><span className="w-24 text-right font-semibold">{formatBRL(p.total)}</span></li>)}</ol>}
        </Card>
      </>}
      {aba === "drinks" && drinksAtivo && <>
        {drinksQ.isLoading ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"><Skeleton className="h-28" /><Skeleton className="h-28" /><Skeleton className="h-28" /></div>
        ) : drinksQ.isError ? (
          <ErrorState onRetry={() => drinksQ.refetch()} />
        ) : drinksQ.data && !drinksQ.data.categoriaDisponivel ? (
          <EmptyState titulo="Categoria Drinks não encontrada" descricao="Cadastre a categoria Drinks no cardápio para acompanhar as vendas por aqui." />
        ) : drinksQ.data && <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <Kpi icon={Beer} label="Drinks vendidos" valor={`${drinksQ.data.totalQuantidade.toLocaleString("pt-BR", { maximumFractionDigits: 3 })} un.`} destaque />
            <Kpi icon={TrendingUp} label="Vendas dos drinks" valor={formatBRL(drinksQ.data.totalFaturamento)} />
            <Kpi icon={ClipboardList} label="Drinks diferentes vendidos" valor={String(drinksQ.data.porProduto.length)} />
          </div>

          <div className="grid gap-6 xl:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>{modo === "ano" ? "Drinks vendidos por mês" : "Drinks vendidos por dia"}</CardTitle></CardHeader>
              <div className="h-72 p-4">
                {drinksQ.data.porPeriodo.length === 0 ? <EmptyState compacto titulo="Sem drinks vendidos no período" /> : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={drinksQ.data.porPeriodo} margin={{ left: 0, right: 8, top: 8 }}>
                      <CartesianGrid vertical={false} stroke="var(--color-line)" strokeDasharray="3 3" />
                      <XAxis dataKey="periodo" interval={modo === "mes" ? 4 : 0} tick={{ fill: "var(--color-muted)", fontSize: 12 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: "var(--color-muted)", fontSize: 12 }} axisLine={false} tickLine={false} allowDecimals />
                      <Tooltip cursor={{ fill: "var(--color-gold-soft)" }} contentStyle={{ background: "var(--color-bg-soft)", border: "1px solid var(--color-line)", borderRadius: 10, color: "var(--color-cream)" }} formatter={(v) => [Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 3 }), "Drinks vendidos"]} />
                      <Bar dataKey="quantidade" name="Drinks vendidos" fill="var(--color-gold)" radius={[6, 6, 0, 0]} maxBarSize={44} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </Card>

            <Card>
              <CardHeader><CardTitle>Vendas por drink</CardTitle></CardHeader>
              {drinksQ.data.porProduto.length === 0 ? <EmptyState compacto titulo="Sem drinks vendidos no período" /> : (
                <div className="max-h-72 overflow-auto">
                  <table className="w-full min-w-[420px] text-sm">
                    <thead className="sticky top-0 bg-surface text-left text-xs uppercase tracking-wider text-subtle">
                      <tr><th className="px-4 py-3 font-medium">Drink</th><th className="px-4 py-3 text-right font-medium">Unidades</th><th className="px-4 py-3 text-right font-medium">Vendas</th></tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {drinksQ.data.porProduto.map((item) => (
                        <tr key={item.nome}>
                          <td className="px-4 py-3 font-medium">{item.nome}</td>
                          <td className="px-4 py-3 text-right tabular-nums text-muted">{item.quantidade.toLocaleString("pt-BR", { maximumFractionDigits: 3 })}</td>
                          <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatBRL(item.faturamento)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>
        </>}
      </>}
    </div>
  );
}

function Kpi({ icon: Icon, label, valor, destaque }: { icon: LucideIcon; label: string; valor?: string; destaque?: boolean }) {
  return (
    <Card className={destaque ? "border-gold/50 p-5" : "p-5"}>
      <div className="flex items-center justify-between">
        <p className="text-xs uppercase tracking-wider text-subtle">{label}</p>
        <Icon className={destaque ? "h-5 w-5 text-gold" : "h-5 w-5 text-muted"} />
      </div>
      {valor ? <p className={destaque ? "mt-2 font-display text-4xl text-gold" : "mt-2 font-display text-4xl"}>{valor}</p> : <Skeleton className="mt-3 h-9 w-32" />}
    </Card>
  );
}
