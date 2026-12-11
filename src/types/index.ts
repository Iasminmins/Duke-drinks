// Entidades do sistema. Os mesmos tipos serão usados quando a API real entrar.

export type ID = string;
export type ISODate = string;

export type Papel = "admin" | "caixa" | "garcom" | "cozinha" | "bar";

export type StatusComanda = "aberta" | "aguardando_pagamento" | "fechada" | "cancelada";
export type StatusPedido = "recebido" | "preparando" | "pronto" | "entregue" | "cancelado";
export type FormaPagamento = "dinheiro" | "pix" | "debito" | "credito" | "outro";
export type StatusMesa = "livre" | "ocupada" | "chamando" | "aguardando_pagamento";

export interface Estabelecimento {
  id: ID;
  nome: string;
  logoUrl?: string;
  taxaServicoPadrao: number; // em %
  horarioFuncionamento: string;
  mensagemTopo: string;
  endereco: string;
  celularObrigatorioComanda?: boolean;
  garcomPodeReceberPagamento?: boolean;
  /** cor de destaque da marca (#RRGGBB) */
  corPrimaria?: string;
  modulos: { balcao: boolean; estoque: boolean; nfce: boolean; delivery?: boolean };
  fiscalCnpj?: string;
  fiscalIe?: string;
  fiscalUf?: string;
  fiscalCodigoMunicipio?: string;
  fiscalRegime?: string;
  fiscalAmbiente?: "homologacao" | "producao";
  abasOcultasAdmin?: string[];
}

export interface Usuario {
  id: ID;
  nome: string;
  papel: Papel;
  ativo: boolean;
  /** nome de acesso (ex.: "rafael") */
  login: string;
  /** senha — só existe na demo (guardada em texto no navegador); no back-end real vira hash */
  senha?: string;
}

export interface Setor {
  id: ID;
  nome: string;
  slug: "cozinha" | "bar" | string;
}

export interface Categoria {
  id: ID;
  nome: string;
  ordem: number;
  ativa: boolean;
}

export interface Adicional {
  id: ID;
  nome: string;
  preco: number;
}

export interface Produto {
  id: ID;
  nome: string;
  descricao: string;
  preco: number;
  precoDelivery?: number | null;
  categoriaId: ID;
  setorId: ID;
  imagemUrl?: string;
  adicionaisIds: ID[];
  esgotado: boolean;
  ativo: boolean;
  destaque?: boolean;
  codigoBarras?: string;
  controlaEstoque?: boolean;
  estoque?: number;
  estoqueMinimo?: number;
  unidade?: string;
  ncm?: string;
  cest?: string;
  cfop?: string;
  origemIcms?: string;
  cstIcms?: string;
  cstPis?: string;
  cstCofins?: string;
}

export interface ItemVendaBalcao {
  produtoId: ID;
  quantidade: number;
}

export interface VendaBalcao {
  id: ID;
  numero: number;
  status: "concluida" | "cancelada";
  caixaFechado?: boolean;
  motivoCancelamento?: string;
  criadoEm: ISODate;
  subtotal: number;
  desconto: number;
  total: number;
  itens: { nome: string; codigoBarras?: string; unidade: string; quantidade: number; precoUnitario: number; total: number }[];
  pagamento: { forma: FormaPagamento; valor: number; valorRecebido?: number; troco?: number };
  fiscal?: DocumentoFiscal;
}

export interface DocumentoFiscal {
  id: ID;
  vendaId: ID;
  status: "pendente" | "autorizado" | "rejeitado" | "cancelado";
  numero?: string;
  serie?: string;
  chaveAcesso?: string;
  protocolo?: string;
  urlDanfe?: string;
  urlXml?: string;
  urlQrcode?: string;
  urlConsulta?: string;
  mensagem: string;
}

export interface Mesa {
  id: ID;
  numero: number;
  lugares: number;
  ativa: boolean;
}

export interface Comanda {
  id: ID;
  /** número da comanda: é como a equipe chama (ex.: "comanda 27") */
  numero: number;
  /** segredo do QR do cliente; só a equipe e o dono da comanda recebem */
  token: string;
  /** mesa é opcional: só indica onde a pessoa está */
  mesaId?: ID;
  mesaNumero?: number;
  status: StatusComanda;
  abertaEm: ISODate;
  abertaPor: ID;
  fechadaEm?: ISODate;
  fechadaPor?: ID;
  cobrarTaxaServico: boolean;
  desconto: number;
  chamandoGarcom: boolean;
  chamadoEm?: ISODate;
  /** quem é o dono da comanda (preenchido pelo garçom ou pelo próprio cliente no QR) */
  clienteNome?: string;
  /** só dígitos, com DDD (ex.: 24999998888) */
  clienteCelular?: string;
  tipoAtendimento?: "local" | "delivery";
  enderecoEntrega?: string;
  statusEntrega?: "recebido" | "preparando" | "pronto" | "saiu" | "entregue";
  formaPagamentoDelivery?: "dinheiro" | "pix" | "debito" | "credito";
  observacaoFechamento?: string;
  arquivadaEm?: ISODate;
  arquivadaPor?: ID;
  dadosHistoricoEditadosEm?: ISODate;
  dadosHistoricoEditadosPor?: ID;
}

export interface ItemAdicional {
  adicionalId: ID;
  nome: string;
  preco: number;
}

export interface ItemPedido {
  id: ID;
  produtoId: ID;
  nome: string;
  precoUnitario: number;
  quantidade: number;
  unidade?: string;
  adicionais: ItemAdicional[];
  observacao?: string;
  setorId: ID;
  status: StatusPedido;
  /** item virtual de um rateio; o registro original continua único para produção e estoque */
  valorDividido?: number;
  divisao?: {
    id: ID;
    parte: number;
    partes: number;
    comandaOrigemNumero: number;
    itemOrigemId: ID;
    origem: boolean;
  };
}

export interface Pedido {
  id: ID;
  numero: number;
  comandaId: ID;
  comandaNumero: number;
  origem: "cliente" | "garcom" | "delivery";
  criadoEm: ISODate;
  atualizadoEm: ISODate;
  itens: ItemPedido[];
  divisaoDeComandaOrigemNumero?: number;
}

export interface Pagamento {
  id: ID;
  comandaId: ID;
  caixaId: ID;
  forma: FormaPagamento;
  valor: number;
  valorRecebido?: number;
  troco?: number;
  usuarioId: ID;
  criadoEm: ISODate;
  estornado: boolean;
  motivoEstorno?: string;
  estornadoPor?: ID;
  estornadoEm?: ISODate;
}

export interface Caixa {
  id: ID;
  abertoPor: ID;
  abertoEm: ISODate;
  fundoInicial: number;
  fechadoEm?: ISODate;
  fechadoPor?: ID;
  valoresContados?: Partial<Record<FormaPagamento, number>>;
}

/** Ticket = itens de um pedido que pertencem a um setor (o que aparece no KDS) */
export interface TicketKds {
  pedidoId: ID;
  numero: number;
  origem: "cliente" | "garcom" | "delivery";
  comandaNumero: number;
  /** nome do dono da comanda, quando houver */
  clienteNome?: string;
  criadoEm: ISODate;
  status: StatusPedido;
  itens: ItemPedido[];
}

export interface TotaisComanda {
  subtotal: number;
  taxaServico: number;
  desconto: number;
  total: number;
  pago: number;
  restante: number;
}

export interface ComandaDetalhada extends Comanda {
  pedidos: Pedido[];
  pagamentos: Pagamento[];
  totais: TotaisComanda;
}

export interface MesaComStatus extends Mesa {
  status: StatusMesa;
  /** primeira comanda ativa (atalho) */
  comanda?: Comanda;
  /** todas as comandas ativas da mesa (pode haver várias: comandas individuais) */
  comandas: Comanda[];
  /** soma de todas as comandas ativas */
  totalParcial?: number;
}

export interface Notificacao {
  id: ID;
  tipo: "chamado" | "pronto" | "conta";
  comandaNumero: number;
  clienteNome?: string;
  mensagem: string;
  criadoEm: ISODate;
  refId: ID;
}

export interface ResumoDashboard {
  faturamentoDia: number;
  ticketMedio: number;
  comandasFechadas: number;
  comandasAbertas: number;
  maisVendidos: { nome: string; quantidade: number; total: number }[];
  itensPorPeriodoProduto: { periodo: string; produto: string; quantidade: number }[];
  porHora: { hora: string; total: number }[];
  porForma: { forma: FormaPagamento; total: number }[];
  pedidosDelivery: number;
  faturamentoDelivery: number;
}

export interface ResumoDrinks {
  categoriaDisponivel: boolean;
  totalQuantidade: number;
  totalFaturamento: number;
  porProduto: { nome: string; quantidade: number; faturamento: number }[];
  porPeriodo: { periodo: string; quantidade: number }[];
}
