import { ImprimirMesas } from "./imprimir-mesas";

export default async function ImprimirMesasPage({ searchParams }: { searchParams: Promise<{ mesa?: string }> }) {
  const { mesa } = await searchParams;
  const numero = mesa && /^\d{1,4}$/.test(mesa) && Number(mesa) > 0 ? Number(mesa) : null;
  return <ImprimirMesas numero={numero} filtroInvalido={!!mesa && !numero} />;
}
