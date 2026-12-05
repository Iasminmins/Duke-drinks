import type { DocumentoFiscal, FormaPagamento, Produto, VendaBalcao } from "@/types";
import { rpc } from "./_rpc";

export interface ProdutoEstoque extends Pick<Produto, "id" | "nome" | "preco" | "precoDelivery" | "codigoBarras" | "controlaEstoque" | "estoque" | "estoqueMinimo" | "unidade" | "esgotado"> {}
export type MotivoMovimentoEstoque = "saldo_inicial" | "compra" | "devolucao" | "venda_balcao" | "venda_comanda" | "venda_comanda_cancelada" | "ajuste_comanda" | "perda" | "vencimento" | "consumo_interno" | "quebra" | "contagem" | "outro";

export function buscarProdutoBalcao(codigo: string): Promise<ProdutoEstoque | null> {
  return rpc("buscarProdutoBalcao", codigo);
}
export function listarProdutosBalcao(): Promise<ProdutoEstoque[]> {
  return rpc("listarProdutosBalcao");
}
export function listarVendasBalcao(): Promise<VendaBalcao[]> {
  return rpc("listarVendasBalcao");
}
export function registrarVendaBalcao(dados: {
  itens: { produtoId: string; quantidade: number }[];
  forma: FormaPagamento;
  canal: "loja_fisica" | "delivery";
  valorRecebido?: number;
  desconto?: number;
  clienteNome?: string;
  clienteDocumento?: string;
  emitirNfce: boolean;
  requestKey: string;
}): Promise<VendaBalcao> {
  return rpc("registrarVendaBalcao", dados);
}
export function estornarVendaBalcao(vendaId: string, motivo: string): Promise<void> {
  return rpc("estornarVendaBalcao", vendaId, motivo);
}
export function emitirNfce(vendaId: string): Promise<DocumentoFiscal> {
  return rpc("emitirNfce", vendaId);
}
export function listarEstoque(): Promise<ProdutoEstoque[]> {
  return rpc("listarEstoque");
}
export function listarMovimentosEstoque(): Promise<{ id: string; criadoEm: string; produtoNome: string; tipo: string; motivo: MotivoMovimentoEstoque; quantidade: number; observacao: string; usuarioNome: string }[]> {
  return rpc("listarMovimentosEstoque");
}
export function movimentarEstoque(dados: {
  produtoId: string;
  tipo: "entrada" | "saida" | "ajuste";
  motivo: MotivoMovimentoEstoque;
  quantidade: number;
  observacao?: string;
}): Promise<void> {
  return rpc("movimentarEstoque", dados);
}
