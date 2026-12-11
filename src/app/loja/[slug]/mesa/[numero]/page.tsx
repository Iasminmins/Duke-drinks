import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MarcaProvider } from "@/components/brand/marca";
import { CardapioMesa } from "@/components/cliente/cardapio-mesa";
import { marcaPorSlugPublico } from "@/server/tenant";

export const metadata: Metadata = { title: "Cardápio", robots: { index: false } };

export default async function CardapioPublicoMesaPage({ params }: { params: Promise<{ slug: string; numero: string }> }) {
  const { slug, numero } = await params;
  if (!/^\d{1,4}$/.test(numero) || Number(numero) < 1) notFound();
  const marca = await marcaPorSlugPublico(slug);
  if (!marca) notFound();
  return <MarcaProvider marca={marca} plataforma><CardapioMesa numero={Number(numero)} slug={marca.slug} /></MarcaProvider>;
}
