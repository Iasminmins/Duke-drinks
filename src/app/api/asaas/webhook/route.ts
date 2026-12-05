import { NextRequest, NextResponse } from "next/server";
import { tokenWebhookValido } from "@/server/asaas";
import { processarEventoAsaas, validarTipoEvento } from "@/server/handlers/asaas-billing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!tokenWebhookValido(req.headers.get("asaas-access-token"))) {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 401 });
  }
  let payload: unknown;
  try { payload = await req.json(); }
  catch { return NextResponse.json({ erro: "JSON inválido" }, { status: 400 }); }
  if (!validarTipoEvento(payload)) return NextResponse.json({ erro: "Evento inválido" }, { status: 400 });
  try {
    await processarEventoAsaas(payload);
    return NextResponse.json({ recebido: true }, { status: 200 });
  } catch (e) {
    console.error("[asaas:webhook] falha ao processar evento", e instanceof Error ? e.message : "erro desconhecido");
    return NextResponse.json({ erro: "Falha temporária no processamento" }, { status: 500 });
  }
}
