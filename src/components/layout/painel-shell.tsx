"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, ChevronRight, Menu, PanelLeftClose, PanelLeftOpen, X, type LucideIcon } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Coroa } from "@/components/brand/coroa";
import { UserMenu } from "./user-menu";
import { cn } from "@/lib/utils";
import { useSession } from "@/stores/session";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getEstabelecimento } from "@/services/config.service";
import { alternarEstabelecimento, listarEstabelecimentosAcessiveis } from "@/services/config.service";
import { toast } from "sonner";
import { mensagemErro } from "@/lib/errors";

export interface ItemNav {
  href: string;
  label: string;
  icon: LucideIcon;
  /** sub-itens aparecem indentados */
  filhos?: { href: string; label: string }[];
  exato?: boolean;
  somenteGrupo?: boolean;
  colapsavel?: boolean;
  papeis?: ("admin" | "caixa" | "garcom" | "cozinha" | "bar")[];
  modulo?: "balcao" | "estoque" | "delivery";
}

/**
 * Shell com sidebar para Admin e Caixa.
 * - desktop: sidebar fixa (recolhível quando `recolhivel`)
 * - mobile: vira drawer
 */
export function PainelShell({
  nav,
  titulo,
  migalhas,
  extraHeader,
  recolhivel,
  children,
}: {
  nav: ItemNav[];
  titulo: string;
  migalhas: Record<string, string>;
  extraHeader?: ReactNode;
  recolhivel?: boolean;
  children: ReactNode;
}) {
  const path = usePathname();
  const usuario = useSession((s) => s.usuario);
  const estabelecimentoQ = useQuery({ queryKey: ["estabelecimento"], queryFn: getEstabelecimento });
  const queryClient = useQueryClient();
  const lojasQ = useQuery({ queryKey: ["estabelecimentos-acessiveis"], queryFn: listarEstabelecimentosAcessiveis, enabled: usuario?.papel === "admin" });
  const trocarLoja = useMutation({
    mutationFn: alternarEstabelecimento,
    onSuccess: (loja) => {
      useSession.getState().entrar(loja.usuario);
      toast.success(`Acessando ${loja.nome}`);
      queryClient.clear();
      window.location.assign("/admin");
    },
    onError: (e) => toast.error(mensagemErro(e)),
  });
  const ocultas = usuario?.papel === "admin" ? new Set(estabelecimentoQ.data?.abasOcultasAdmin ?? []) : new Set<string>();
  const navVisivel = nav.flatMap((item) => {
    if (item.papeis && usuario?.papel !== "admin" && !item.papeis.includes(usuario?.papel as NonNullable<typeof usuario>["papel"])) return [];
    if (item.modulo === "delivery" && (!estabelecimentoQ.data || estabelecimentoQ.data.modulos?.delivery !== true)) return [];
    if (item.modulo && usuario?.papel !== "admin") {
      const ativo = item.modulo === "delivery"
        ? estabelecimentoQ.data?.modulos?.delivery === true
        : estabelecimentoQ.data?.modulos?.[item.modulo];
      if (!ativo) return [];
    }
    if (usuario?.papel === "admin" && !item.somenteGrupo && item.href !== "/admin/configuracoes" && ocultas.has(item.href)) return [];
    const filhos = item.filhos?.filter((filho) => !ocultas.has(filho.href));
    if (item.somenteGrupo && !filhos?.length) return [];
    return [{ ...item, filhos }];
  });
  const [drawer, setDrawer] = useState(false);
  const [recolhido, setRecolhido] = useState(false);
  const [temaClaro, setTemaClaro] = useState(false);
  const [gruposAbertos, setGruposAbertos] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const grupoAtivo = navVisivel.find((item) => item.colapsavel && item.filhos?.some((filho) => ativo(filho.href)));
    if (grupoAtivo) setGruposAbertos((atuais) => ({ ...atuais, [grupoAtivo.href]: true }));
  }, [path]);

  useEffect(() => {
    setTemaClaro(localStorage.getItem("comandou:tema-painel") === "claro");
  }, []);

  const alternarTema = () => {
    setTemaClaro((atual) => {
      const proximo = !atual;
      localStorage.setItem("comandou:tema-painel", proximo ? "claro" : "escuro");
      return proximo;
    });
  };

  const ativo = (href: string, exato?: boolean) => (exato ? path === href : path === href || path.startsWith(href + "/"));

  // breadcrumb: monta a partir dos segmentos conhecidos
  const segmentos = path.split("/").filter(Boolean);
  const trilha = segmentos
    .map((_, i) => "/" + segmentos.slice(0, i + 1).join("/"))
    .filter((href) => migalhas[href])
    .map((href) => ({ href, label: migalhas[href] }));

  const Lista = ({ mini }: { mini?: boolean }) => (
    <nav aria-label={titulo} className="space-y-1">
      {navVisivel.map((item) => {
        const Icon = item.icon;
        const on = ativo(item.href, item.exato) || !!item.filhos?.some((f) => ativo(f.href));
        return (
          <div key={item.href}>
            {item.somenteGrupo ? (
              <div role="heading" aria-level={2} title={mini ? item.label : undefined}>
                {item.colapsavel ? <button
                  type="button"
                  aria-expanded={gruposAbertos[item.href] ?? !!item.filhos?.some((filho) => ativo(filho.href))}
                  aria-controls={`nav-grupo-${item.href.replace(/[^a-z0-9]/gi, "-")}`}
                  onClick={() => setGruposAbertos((atuais) => ({ ...atuais, [item.href]: !(atuais[item.href] ?? !!item.filhos?.some((filho) => ativo(filho.href))) }))}
                  className={cn("flex h-10 w-full items-center gap-3 px-3 text-left text-xs font-semibold uppercase tracking-wider text-subtle", mini && "justify-center px-0")}
                >
                  <Icon className="h-4 w-4 shrink-0" />{!mini && <><span>{item.label}</span><ChevronDown className={cn("ml-auto h-4 w-4 transition-transform", (gruposAbertos[item.href] ?? !!item.filhos?.some((filho) => ativo(filho.href))) && "rotate-180")} /></>}
                </button> : <div className={cn("flex h-10 items-center gap-3 px-3 text-xs font-semibold uppercase tracking-wider text-subtle", mini && "justify-center px-0")}>
                  <Icon className="h-4 w-4 shrink-0" />{!mini && <span>{item.label}</span>}
                </div>}
              </div>
            ) : <Link
              href={item.href}
              title={mini ? item.label : undefined}
              aria-current={on ? "page" : undefined}
              className={cn(
                "group flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors",
                on ? "bg-red-soft text-cream" : "text-muted hover:bg-surface hover:text-cream",
                mini && "justify-center px-0",
              )}
            >
              <Icon className={cn("h-5 w-5 shrink-0", on && "text-gold")} />
              {!mini && <span className="truncate">{item.label}</span>}
              {!mini && on && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-gold" />}
            </Link>}
            {!mini && item.filhos && (
              <div id={item.colapsavel ? `nav-grupo-${item.href.replace(/[^a-z0-9]/gi, "-")}` : undefined} hidden={item.colapsavel && !(gruposAbertos[item.href] ?? !!item.filhos.some((filho) => ativo(filho.href)))} className="ml-6 mt-1 space-y-0.5 border-l border-line pl-3">
                {item.filhos.map((f) => (
                  <Link
                    key={f.href}
                    href={f.href}
                    aria-current={ativo(f.href) ? "page" : undefined}
                    className={cn(
                      "block rounded-md px-2 py-1.5 text-sm",
                      ativo(f.href) ? "text-gold" : "text-subtle hover:text-cream",
                    )}
                  >
                    {f.label}
                  </Link>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );

  return (
    <div className={cn("flex min-h-dvh bg-bg", temaClaro && "tema-claro")}>
      {/* sidebar desktop */}
      <aside
        className={cn(
          "sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-bg-soft transition-[width] duration-200 lg:flex",
          recolhido ? "w-[76px]" : "w-64",
        )}
      >
        <div className={cn("flex h-20 items-center border-b border-line", recolhido ? "justify-center" : "px-6")}>
          {recolhido ? <Coroa className="h-5 w-7 text-gold" /> : <Logo compacto marcaAtual={{ nome: estabelecimentoQ.data?.nome ?? "", logoUrl: estabelecimentoQ.data?.logoUrl ?? null }} />}
          {!recolhido && <span className="ml-3 rounded-md bg-surface px-2 py-0.5 text-[11px] uppercase tracking-wider text-muted">{titulo}</span>}
        </div>
        <div className="flex-1 overflow-y-auto p-3">
          <Lista mini={recolhido} />
        </div>
        {recolhivel && (
          <button
            onClick={() => setRecolhido((v) => !v)}
            className="m-3 flex h-10 items-center justify-center gap-2 rounded-lg text-sm text-subtle hover:bg-surface hover:text-cream"
            aria-label={recolhido ? "Expandir menu" : "Recolher menu"}
          >
            {recolhido ? <PanelLeftOpen className="h-5 w-5" /> : <><PanelLeftClose className="h-5 w-5" /> Recolher</>}
          </button>
        )}
      </aside>

      {/* drawer mobile */}
      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/70" onClick={() => setDrawer(false)} aria-hidden />
          <aside className="absolute inset-y-0 left-0 flex w-72 animate-fade-in flex-col border-r border-line bg-bg-soft">
            <div className="flex h-16 items-center justify-between border-b border-line px-4">
              <Logo compacto marcaAtual={{ nome: estabelecimentoQ.data?.nome ?? "", logoUrl: estabelecimentoQ.data?.logoUrl ?? null }} />
              <button onClick={() => setDrawer(false)} aria-label="Fechar menu" className="grid h-10 w-10 place-items-center rounded-lg hover:bg-surface">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3">
              <Lista />
            </div>
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-bg/90 px-4 backdrop-blur lg:h-20 lg:px-8">
          <button
            onClick={() => setDrawer(true)}
            className="grid h-10 w-10 place-items-center rounded-lg border border-line lg:hidden"
            aria-label="Abrir menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <ol className="flex min-w-0 items-center gap-1.5 text-sm" aria-label="Você está em">
            {trilha.map((m, i) => (
              <li key={m.href} className={cn("flex min-w-0 items-center gap-1.5", i < trilha.length - 1 && "hidden sm:flex")}>
                {i > 0 && <ChevronRight className="h-4 w-4 shrink-0 text-subtle" />}
                {i === trilha.length - 1 ? (
                  <h1 className="truncate font-display text-xl text-cream lg:text-2xl">{m.label}</h1>
                ) : (
                  <Link href={m.href} className="truncate text-muted hover:text-cream">
                    {m.label}
                  </Link>
                )}
              </li>
            ))}
          </ol>
          <div className="ml-auto flex items-center gap-3">
            {lojasQ.data && lojasQ.data.length > 1 && (
              <label className="flex min-w-0 max-w-[34vw] items-center gap-2 text-xs text-muted sm:max-w-48">
                <span className="sr-only">Estabelecimento ativo</span>
                <select
                  aria-label="Estabelecimento ativo"
                  value={lojasQ.data.find((l) => l.atual)?.id ?? ""}
                  disabled={trocarLoja.isPending}
                  onChange={(e) => trocarLoja.mutate(e.target.value)}
                  className="h-9 min-w-0 max-w-full rounded-lg border border-line bg-bg-soft px-1.5 text-xs text-cream outline-none focus:border-gold sm:h-10 sm:px-2 sm:text-sm"
                >
                  {lojasQ.data.map((loja) => <option key={loja.id} value={loja.id}>{loja.nome}</option>)}
                </select>
              </label>
            )}
            {extraHeader}
            <UserMenu temaClaro={temaClaro} alternarTema={alternarTema} />
          </div>
        </header>
        <main className="flex-1 animate-fade-in px-4 py-5 sm:px-6 lg:px-8 lg:py-6">{children}</main>
      </div>
    </div>
  );
}
