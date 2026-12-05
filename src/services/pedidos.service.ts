import type { Notificacao, Pedido, StatusPedido, TicketKds } from "@/types";
import { rpc } from "./_rpc";

export interface NovoItem {
  produtoId: string;
  quantidade: number;
  adicionaisIds: string[];
  observacao?: string;
}

export interface NovoPedido {
  comandaId: string;
  origem: "cliente" | "garcom";
  canal?: "loja_fisica" | "delivery";
  itens: NovoItem[];
  /** obrigatório quando origem = cliente */
  codigo?: string;
}

export interface NovoDelivery {
  clienteNome: string;
  clienteCelular: string;
  enderecoEntrega: string;
  observacao?: string;
  formaPagamento: "dinheiro" | "pix" | "credito" | "debito";
  itens: NovoItem[];
}

export interface DeliveryResumo {
  id: string;
  numero: number;
  status: string;
  statusEntrega: string;
  abertaEm: string;
  clienteNome?: string;
  clienteCelular?: string;
  enderecoEntrega: string;
  formaPagamento?: "dinheiro" | "pix" | "credito" | "debito";
  total: number;
  pedidos: Pedido[];
}

export interface ClienteDelivery {
  id: string;
  nome: string;
  celular: string;
  endereco: string;
  observacao?: string;
  atualizadoEm: string;
}
export function listarClientesDelivery(): Promise<ClienteDelivery[]> { return rpc("listarClientesDelivery"); }
export function salvarClienteDelivery(cliente: Omit<ClienteDelivery, "id" | "atualizadoEm"> & { id?: string }): Promise<ClienteDelivery> {
  return rpc("salvarClienteDelivery", cliente);
}

export interface ProdutoMaisVendidoDelivery { nome: string; unidade?: string; quantidade: number; total: number }

export function criarPedidoDelivery(dados: NovoDelivery): Promise<{ id: string; numero: number }> {
  return rpc("criarPedidoDelivery", dados);
}
export function listarDelivery(): Promise<DeliveryResumo[]> { return rpc("listarDelivery"); }
export function avancarEntrega(comandaId: string): Promise<string> { return rpc("avancarEntrega", comandaId); }
export function maisVendidosDelivery(de?: string, ate?: string): Promise<ProdutoMaisVendidoDelivery[]> {
  return rpc("maisVendidosDelivery", de, ate);
}

export function criarPedido(dados: NovoPedido): Promise<Pedido> {
  return rpc("criarPedido", dados);
}

/** tickets do KDS de um setor (cozinha/bar) */
export function listarTickets(setorSlug: string): Promise<TicketKds[]> {
  return rpc("listarTickets", setorSlug);
}

/** avança todos os itens do ticket (pedido + setor) para o próximo status */
export function avancarTicket(pedidoId: string, setorSlug: string): Promise<StatusPedido> {
  return rpc("avancarTicket", pedidoId, setorSlug);
}

/** volta um passo (toque errado no KDS) */
export function voltarTicket(pedidoId: string, setorSlug: string): Promise<void> {
  return rpc("voltarTicket", pedidoId, setorSlug);
}

/** garçom confirma a entrega dos itens prontos de um pedido */
export function marcarEntregue(pedidoId: string): Promise<void> {
  return rpc("marcarEntregue", pedidoId);
}

export function cancelarItem(pedidoId: string, itemId: string): Promise<void> {
  return rpc("cancelarItem", pedidoId, itemId);
}

export function editarQuantidadeItem(pedidoId: string, itemId: string, quantidade: number): Promise<void> {
  return rpc("editarQuantidadeItem", pedidoId, itemId, quantidade);
}

/** feed de avisos do garçom: chamados, pedidos prontos e contas */
export function notificacoesGarcom(): Promise<Notificacao[]> {
  return rpc("notificacoesGarcom");
}
