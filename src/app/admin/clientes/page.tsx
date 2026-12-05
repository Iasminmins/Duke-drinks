"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Pencil, Plus, Search, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input, Textarea } from "@/components/ui/input";
import { EmptyState, ErrorState } from "@/components/ui/empty-state";
import { listarClientesDelivery, salvarClienteDelivery, type ClienteDelivery } from "@/services/pedidos.service";
import { getEstabelecimento } from "@/services/config.service";
import { mensagemErro } from "@/lib/errors";

export default function ClientesPage() {
  const qc = useQueryClient();
  const estQ = useQuery({ queryKey: ["estabelecimento"], queryFn: getEstabelecimento });
  const deliveryAtivo = !!estQ.data && estQ.data.modulos?.delivery === true;
  const q = useQuery({ queryKey: ["clientes-delivery"], queryFn: listarClientesDelivery, enabled: deliveryAtivo });
  const [busca, setBusca] = useState("");
  const [editando, setEditando] = useState<ClienteDelivery | null>(null);
  const [aberto, setAberto] = useState(false);
  const [nome, setNome] = useState("");
  const [celular, setCelular] = useState("");
  const [endereco, setEndereco] = useState("");
  const [observacao, setObservacao] = useState("");
  const salvar = useMutation({
    mutationFn: () => salvarClienteDelivery({ id: editando?.id, nome, celular, endereco, observacao }),
    onSuccess: async () => {
      toast.success("Cliente salvo");
      setAberto(false); setEditando(null); setNome(""); setCelular(""); setEndereco(""); setObservacao("");
      await qc.invalidateQueries({ queryKey: ["clientes-delivery"] });
    },
    onError: (e) => toast.error(mensagemErro(e)),
  });
  const iniciarEdicao = (c: ClienteDelivery) => { setEditando(c); setNome(c.nome); setCelular(c.celular); setEndereco(c.endereco); setObservacao(c.observacao ?? ""); setAberto(true); };
  const lista = (q.data ?? []).filter((c) => `${c.nome} ${c.celular} ${c.endereco}`.toLowerCase().includes(busca.toLowerCase()));

  if (estQ.data && !deliveryAtivo) return <div className="mx-auto max-w-xl pt-10"><EmptyState titulo="Delivery desativado" descricao="Ative o recurso Delivery em Admin → Configurações para gerenciar clientes de entrega." /></div>;

  return <div className="space-y-6">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="font-display text-4xl">Clientes</h1><p className="mt-1 text-sm text-muted">Cadastre e reutilize nome, telefone e endereço nos pedidos de delivery.</p></div>
      <Button onClick={() => { setEditando(null); setNome(""); setCelular(""); setEndereco(""); setObservacao(""); setAberto((v) => !v); }}><Plus className="h-5 w-5" /> Novo cliente</Button>
    </div>
    {aberto && <Card>
      <CardHeader><CardTitle>{editando ? "Editar cliente" : "Novo cliente"}</CardTitle></CardHeader>
      <div className="grid gap-4 p-4 sm:grid-cols-2">
        <Field label="Nome"><Input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome do cliente" /></Field>
        <Field label="Celular com DDD"><Input value={celular} onChange={(e) => setCelular(e.target.value)} inputMode="tel" placeholder="(24) 99999-8888" /></Field>
        <Field label="Endereço" className="sm:col-span-2"><Textarea value={endereco} onChange={(e) => setEndereco(e.target.value)} placeholder="Rua, número, bairro e complemento" /></Field>
        <Field label="Observação" className="sm:col-span-2"><Input value={observacao} onChange={(e) => setObservacao(e.target.value)} placeholder="Referências ou preferências" /></Field>
        <div className="flex gap-2 sm:col-span-2"><Button loading={salvar.isPending} disabled={nome.trim().length < 2 || celular.replace(/\D/g, "").length < 10 || endereco.trim().length < 5} onClick={() => salvar.mutate()}>Salvar cliente</Button><Button variant="secondary" onClick={() => setAberto(false)}>Cancelar</Button></div>
      </div>
    </Card>}
    <Card>
      <CardHeader><CardTitle>{(q.data ?? []).length} clientes cadastrados</CardTitle></CardHeader>
      <div className="relative border-b border-line p-4"><Search className="pointer-events-none absolute left-7 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" /><Input className="pl-9" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome, celular ou endereço" /></div>
      {q.isError ? <div className="p-4"><ErrorState onRetry={() => q.refetch()} /></div> : q.isLoading ? <div className="p-8 text-center text-sm text-muted">Carregando clientes…</div> : lista.length === 0 ? <div className="p-4"><EmptyState titulo="Nenhum cliente encontrado" descricao="Cadastre clientes para preencher os dados mais rápido ao criar pedidos." /></div> : <ul className="divide-y divide-line">{lista.map((c) => <li key={c.id} className="flex flex-wrap items-center gap-3 p-4">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gold-soft text-gold"><UserRound className="h-5 w-5" /></span>
        <span className="min-w-0 flex-1"><b className="block truncate">{c.nome}</b><span className="text-sm text-muted">{c.celular} · {c.endereco}</span>{c.observacao && <span className="block text-xs text-subtle">{c.observacao}</span>}</span>
        <Button size="sm" variant="secondary" onClick={() => iniciarEdicao(c)}><Pencil className="h-4 w-4" /> Editar</Button>
      </li>)}</ul>}
    </Card>
  </div>;
}
