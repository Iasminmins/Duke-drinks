"use client";

import { useEffect, useRef } from "react";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Printer } from "lucide-react";
import { RoleGuard } from "@/components/layout/role-guard";
import { EmptyState } from "@/components/ui/empty-state";
import { listarComandasAtivas } from "@/services/mesas.service";
import { getEstabelecimento } from "@/services/config.service";
import { formatBRL, formatHora } from "@/lib/format";
import { totalItem } from "@/lib/calc";
import { mascaraCpfCnpj } from "@/lib/documento-brasil";

const quantidade = (qtd: number, unidade?: string) => unidade?.toLowerCase() === "kg"
  ? `${Number(qtd).toLocaleString("pt-BR", { minimumFractionDigits: 3, maximumFractionDigits: 3 })} kg`
  : `${Number(qtd).toLocaleString("pt-BR", { maximumFractionDigits: 3 })}×`;

function imprimirComprovante(comprovante: HTMLElement | null) {
  if (!comprovante) return;

  const medicao = document.createElement("div");
  medicao.className = "resumo-medicao";
  const copia = comprovante.cloneNode(true) as HTMLElement;
  medicao.appendChild(copia);

  const estiloMedicao = document.createElement("style");
  estiloMedicao.textContent = `
    .resumo-medicao { position: fixed; top: 0; left: -10000px; width: 58mm; visibility: hidden; }
    .resumo-medicao .resumo-comanda { box-sizing: border-box; width: 44mm; margin: 0 auto; padding: 0; border: 0; border-radius: 0; box-shadow: none; font: 12px/1.4 Arial, sans-serif; }
    .resumo-medicao .resumo-linha { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: start; gap: 1.5mm; padding-right: 4mm; }
    .resumo-medicao .resumo-linha > :first-child { min-width: 0; overflow-wrap: anywhere; }
    .resumo-medicao .resumo-linha > :last-child { min-width: 0; white-space: nowrap; text-align: right; }
    .resumo-medicao .resumo-comanda h1 { font-size: 17px; letter-spacing: 0; }
    .resumo-medicao .resumo-loja { margin: 0 0 3mm; }
    .resumo-medicao .resumo-logo { width: 28mm; height: 12mm; }
    .resumo-medicao .resumo-loja-nome { font-size: 14px; }
    .resumo-medicao .resumo-loja-dados { font-size: 10px; }
    .resumo-medicao .resumo-identificacao { margin: 2mm 0; padding: 0; border-radius: 0; background: #fff; }
    .resumo-medicao .resumo-pedido { margin: 2mm 0; }
    .resumo-medicao .resumo-pedido-titulo { margin-bottom: 1mm; padding-bottom: 1mm; }
    .resumo-medicao .resumo-item { margin: 2mm 0; }
    .resumo-medicao .resumo-secundario { font-size: 11px; }
    .resumo-medicao .resumo-divisor { margin: 2.5mm 0; }
    .resumo-medicao .resumo-total-final { font-size: 15px; }
    .resumo-medicao .resumo-rodape { margin-top: 3mm; }
  `;
  document.head.appendChild(estiloMedicao);
  document.body.appendChild(medicao);

  const alturaPx = copia.getBoundingClientRect().height;
  const alturaMm = Math.max(1, Math.ceil((alturaPx * 25.4) / 96) + 1);
  medicao.remove();
  estiloMedicao.remove();

  const estiloPagina = document.createElement("style");
  estiloPagina.dataset.resumoPagina = "dinamica";
  estiloPagina.textContent = `@page { size: 58mm ${alturaMm}mm; margin: 0; }`;
  document.head.appendChild(estiloPagina);

  const limparEstiloPagina = () => {
    estiloPagina.remove();
    window.removeEventListener("afterprint", limparEstiloPagina);
  };
  window.addEventListener("afterprint", limparEstiloPagina, { once: true });
  window.requestAnimationFrame(() => window.print());
}

export default function ImprimirResumoComanda() {
  const { numero } = useParams<{ numero: string }>();
  const q = useQuery({ queryKey: ["comandas-ativas"], queryFn: listarComandasAtivas });
  const estabelecimentoQ = useQuery({ queryKey: ["estabelecimento"], queryFn: getEstabelecimento });
  const estabelecimento = estabelecimentoQ.data;
  const comanda = q.data?.find((item) => item.numero === Number(numero));
  const impresso = useRef(false);
  const comprovanteRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!comanda || estabelecimentoQ.isLoading || impresso.current) return;
    impresso.current = true;
    const timer = window.setTimeout(() => imprimirComprovante(comprovanteRef.current), 250);
    return () => window.clearTimeout(timer);
  }, [comanda, estabelecimentoQ.isLoading]);

  return (
    <RoleGuard papeis={["admin", "garcom", "caixa"]}>
      <style>{`
        @page { size: auto; margin: 0; }
        .resumo-pagina { min-height: 100vh; background: #f2f3f5; color: #17191f; }
        .resumo-topo { position: sticky; top: 0; z-index: 10; display: flex; align-items: center; gap: 16px; min-height: 72px; padding: 12px clamp(16px, 4vw, 48px); border-bottom: 1px solid #e2e4e9; background: rgba(255,255,255,.94); backdrop-filter: blur(12px); }
        .resumo-topo-texto { flex: 1; }
        .resumo-topo-titulo { margin: 0; color: #17191f; font-size: 15px; font-weight: 700; }
        .resumo-topo-subtitulo { margin: 3px 0 0; color: #737986; font-size: 12px; }
        .resumo-botao { display: inline-flex; height: 44px; align-items: center; justify-content: center; gap: 9px; border: 0; border-radius: 11px; padding: 0 18px; background: #f5b800; color: #17130a; font-size: 14px; font-weight: 700; cursor: pointer; transition: background .15s, transform .15s; }
        .resumo-botao:hover:not(:disabled) { background: #e5aa00; transform: translateY(-1px); }
        .resumo-botao:disabled { cursor: wait; opacity: .55; }
        .resumo-conteudo { padding: 36px 16px 64px; }
        .resumo-ajuda { margin: 0 auto 14px; color: #737986; font-size: 12px; text-align: center; }
        .resumo-comanda { box-sizing: border-box; width: min(100%, 420px); margin: 0 auto; padding: 32px 34px; border: 1px solid #e8e8e8; border-radius: 4px; color: #171717; background: #fff; box-shadow: 0 18px 55px rgba(20,24,35,.12), 0 2px 8px rgba(20,24,35,.05); font: 14px/1.45 Arial, sans-serif; }
        .resumo-marca { margin: 0 0 4px; color: #777; font-size: 10px; font-weight: 700; letter-spacing: .15em; text-align: center; text-transform: uppercase; }
        .resumo-loja { margin: 0 0 12px; text-align: center; }
        .resumo-logo { display: block; width: 112px; height: 48px; margin: 0 auto 7px; object-fit: contain; filter: grayscale(1); }
        .resumo-loja-nome { margin: 0; font-size: 17px; font-weight: 800; line-height: 1.2; text-transform: uppercase; overflow-wrap: anywhere; }
        .resumo-loja-dados { margin: 3px 0 0; color: #4d4d4d; font-size: 11px; line-height: 1.3; overflow-wrap: anywhere; }
        .resumo-comanda h1 { margin: 0; font-size: 21px; font-weight: 800; letter-spacing: -.035em; text-align: center; }
        .resumo-identificacao { margin: 18px 0; padding: 13px 14px; border-radius: 9px; background: #f6f6f6; }
        .resumo-identificacao p { margin: 3px 0; }
        .resumo-pedido { margin: 17px 0; }
        .resumo-pedido-titulo { margin: 0 0 10px; padding-bottom: 7px; border-bottom: 1px solid #e6e6e6; color: #646464; font-size: 11px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; }
          .resumo-linha { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: start; gap: 1.5mm; padding-right: 4mm; }
        .resumo-linha > :first-child { min-width: 0; overflow-wrap: anywhere; }
        .resumo-linha > :last-child { min-width: 0; white-space: nowrap; text-align: right; }
        .resumo-divisor { border: 0; border-top: 1px dashed #b9b9b9; margin: 15px 0; }
        .resumo-item { margin: 10px 0; }
        .resumo-item-nome { font-weight: 600; }
        .resumo-secundario { margin: 4px 0 0; color: #626262; font-size: 11px; }
        .resumo-totais { display: grid; gap: 7px; }
        .resumo-total-final { margin-top: 2px; font-size: 17px; }
        .resumo-rodape { margin: 18px 0 0; color: #555; font-size: 11px; text-align: center; }
        .resumo-comanda, .resumo-comanda * { color: #000; }
        .resumo-status { width: min(100%, 420px); margin: 0 auto; padding: 32px; border: 1px solid #e2e4e9; border-radius: 14px; background: #fff; color: #616775; text-align: center; }
        @media (max-width: 480px) { .resumo-topo { min-height: 64px; gap: 10px; padding: 10px 14px; } .resumo-topo-subtitulo { display: none; } .resumo-botao { height: 42px; padding: 0 13px; font-size: 13px; } .resumo-conteudo { padding: 22px 12px 40px; } .resumo-comanda { padding: 26px 22px; } }
        @media print {
          html, body { width: 58mm !important; height: auto !important; min-height: 0 !important; margin: 0 !important; padding: 0 !important; background: #fff !important; color: #000 !important; color-scheme: light !important; }
          .resumo-pagina { min-height: 0 !important; height: auto !important; padding: 0; background: #fff; }
          .resumo-topo, .resumo-ajuda { display: none !important; }
          .resumo-conteudo { height: auto !important; min-height: 0 !important; margin: 0; padding: 0; }
          .resumo-comanda { width: 44mm; height: auto !important; min-height: 0 !important; margin: 0 auto; padding: 0; border: 0; border-radius: 0; box-shadow: none; font: 12px/1.4 Arial, sans-serif; }
          .resumo-comanda, .resumo-comanda * { color: #000 !important; }
          .resumo-comanda h1 { font-size: 17px; letter-spacing: 0; }
          .resumo-loja { margin: 0 0 3mm; }
          .resumo-logo { width: 28mm; height: 12mm; margin-bottom: 1mm; }
          .resumo-loja-nome { font-size: 14px; }
          .resumo-loja-dados { font-size: 10px; }
          .resumo-identificacao { margin: 2mm 0; padding: 0; border-radius: 0; background: #fff; }
          .resumo-pedido { margin: 2mm 0; }
          .resumo-pedido-titulo { margin-bottom: 1mm; padding-bottom: 1mm; }
          .resumo-item { margin: 2mm 0; }
          .resumo-secundario { font-size: 11px; }
          .resumo-divisor { margin: 2.5mm 0; }
          .resumo-total-final { font-size: 15px; }
          .resumo-rodape { margin-top: 3mm; }
        }
      `}</style>

      <div className="resumo-pagina">
        <header className="resumo-topo no-print">
          <div className="resumo-topo-texto">
            <p className="resumo-topo-titulo">Resumo da comanda {numero}</p>
            <p className="resumo-topo-subtitulo">Confira os itens e valores antes de imprimir</p>
          </div>
          <button onClick={() => imprimirComprovante(comprovanteRef.current)} disabled={!comanda} className="resumo-botao">
            <Printer className="h-4 w-4" /> Imprimir resumo
          </button>
        </header>

        <div className="resumo-conteudo">
          {comanda && <p className="resumo-ajuda no-print">PRÉVIA DO COMPROVANTE <span aria-hidden="true">·</span> IMPRESSORA TÉRMICA 58 MM</p>}
          {q.isLoading && <div className="resumo-status" role="status">Carregando resumo da comanda…</div>}
          {q.isError && <div className="resumo-status" role="alert">Não foi possível carregar esta comanda. Atualize a página e tente novamente.</div>}
          {q.isSuccess && !comanda && <div className="resumo-status"><EmptyState titulo="Comanda não encontrada" descricao="Ela pode já ter sido paga ou cancelada." /></div>}
          {comanda && (
            <main ref={comprovanteRef} className="resumo-comanda" aria-label={`Resumo da comanda ${comanda.numero}`}>
              <div className="resumo-loja">
                {estabelecimento?.logoUrl && <img className="resumo-logo" src={estabelecimento.logoUrl} alt="" />}
                {estabelecimento?.nome && <p className="resumo-loja-nome">{estabelecimento.nome}</p>}
                {estabelecimento?.endereco?.trim() && <p className="resumo-loja-dados">{estabelecimento.endereco}</p>}
                {estabelecimento?.fiscalCnpj && <p className="resumo-loja-dados">CNPJ: {mascaraCpfCnpj(estabelecimento.fiscalCnpj)}</p>}
                {estabelecimento?.fiscalIe && <p className="resumo-loja-dados">IE: {estabelecimento.fiscalIe}</p>}
              </div>
              <p className="resumo-marca">Comprovante de consumo</p>
              <h1>Resumo da comanda</h1>
              <hr className="resumo-divisor" />
              <div className="resumo-identificacao">
                <p><b>Comanda {comanda.numero}</b></p>
                {comanda.clienteNome && <p>Cliente: {comanda.clienteNome}</p>}
                {comanda.mesaNumero && <p>Mesa: {comanda.mesaNumero}</p>}
                <p>Aberta em: {new Date(comanda.abertaEm).toLocaleString("pt-BR")}</p>
              </div>

              {comanda.pedidos.flatMap((pedido) => {
                const itens = pedido.itens.filter((item) => item.status !== "cancelado");
                if (!itens.length) return [];
                return [
                  <section className="resumo-pedido" key={pedido.id}>
                    <p className="resumo-pedido-titulo">Pedido #{pedido.numero} <span>· {formatHora(pedido.criadoEm)}</span></p>
                    {itens.map((item) => (
                      <div className="resumo-item" key={item.id}>
                        <div className="resumo-linha"><span className="resumo-item-nome">{quantidade(item.quantidade, item.unidade)} {item.nome}</span><b>{formatBRL(totalItem(item))}</b></div>
                        {item.adicionais.length > 0 && <p className="resumo-secundario">Adicionais: {item.adicionais.map((adicional) => adicional.nome).join(", ")}</p>}
                        {item.observacao && <p className="resumo-secundario">Obs.: {item.observacao}</p>}
                      </div>
                    ))}
                  </section>,
                ];
              })}

              <hr className="resumo-divisor" />
              <div className="resumo-totais">
                <div className="resumo-linha"><span>Subtotal</span><span>{formatBRL(comanda.totais.subtotal)}</span></div>
                {comanda.totais.taxaServico > 0 && <div className="resumo-linha"><span>Taxa de serviço</span><span>{formatBRL(comanda.totais.taxaServico)}</span></div>}
                {comanda.totais.desconto > 0 && <div className="resumo-linha"><span>Desconto</span><span>− {formatBRL(comanda.totais.desconto)}</span></div>}
                <div className="resumo-linha resumo-total-final"><b>TOTAL</b><b>{formatBRL(comanda.totais.total)}</b></div>
                {comanda.totais.pago > 0 && <>
                  <div className="resumo-linha"><span>Pago</span><span>{formatBRL(comanda.totais.pago)}</span></div>
                  <div className="resumo-linha"><b>Restante</b><b>{formatBRL(comanda.totais.restante)}</b></div>
                </>}
              </div>
              <hr className="resumo-divisor" />
              <p className="resumo-rodape">Obrigado pela preferência!<br /><b>Documento não fiscal</b></p>
            </main>
          )}
        </div>
      </div>
    </RoleGuard>
  );
}
