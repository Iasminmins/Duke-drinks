import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CardapioMesa } from "@/components/cliente/cardapio-mesa";

export const metadata: Metadata = { title: "Cardápio", robots: { index: false } };

export default async function CardapioMesaPage({ params }: { params: Promise<{ numero: string }> }) {
  const { numero } = await params;
  if (!/^\d{1,4}$/.test(numero) || Number(numero) < 1) notFound();
  return <CardapioMesa numero={Number(numero)} />;
}
