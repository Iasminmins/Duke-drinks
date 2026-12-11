import type { ResumoDashboard, ResumoDrinks } from "@/types";
import { rpc } from "./_rpc";

/** indicadores das últimas 24h (cobre o expediente que vira a meia-noite) */
export function getResumoDashboard(de?: string, ate?: string, agrupamento?: "dia" | "semana" | "mes" | "ano"): Promise<ResumoDashboard> {
  return rpc("getResumoDashboard", de, ate, agrupamento);
}

export function getResumoDrinks(de?: string, ate?: string, agrupamento?: "dia" | "semana" | "mes" | "ano"): Promise<ResumoDrinks> {
  return rpc("getResumoDrinks", de, ate, agrupamento);
}
