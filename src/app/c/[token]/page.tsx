import type { Metadata } from "next";
import { MarcaProvider } from "@/components/brand/marca";
import { ClienteApp } from "@/components/cliente/cliente-app";
import { marcaPorTokenPublico } from "@/server/tenant";

export const metadata: Metadata = { title: "Cardápio", robots: { index: false } };

export default async function ComandaPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  let marca = null;
  try {
    marca = await marcaPorTokenPublico(token, "comanda");
  } catch {
    // A tela do cliente continua carregando e mostra seu próprio estado de erro.
  }
  return <MarcaProvider marca={marca} plataforma={false}><ClienteApp token={token} /></MarcaProvider>;
}
