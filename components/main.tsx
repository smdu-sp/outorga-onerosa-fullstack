/** @format */

"use client";

import { AppSidebar } from "@/components/sidebar/app-sidebar";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { filtrarMenu } from "@/lib/menu";
import { NavigationGuardProvider } from "@/providers/NavigationGuardProvider";
import {
  AlertTriangle,
  BarChart3,
  BookLock,
  Calculator,
  ClipboardList,
  FolderOpen,
  House,
  HandCoins,
  ListChecks,
  Lock,
  LucideProps,
  Target,
  Terminal,
  Users,
} from "lucide-react";
import {
  ForwardRefExoticComponent,
  ReactNode,
  RefAttributes,
  type CSSProperties,
} from "react";

export interface IMenu {
  icone: ForwardRefExoticComponent<
    Omit<LucideProps, "ref"> & RefAttributes<SVGSVGElement>
  >;
  titulo: string;
  url?: string;
  permissao?: string;
  badge?: number;
  subItens?: ISubMenu[];
}

export interface ISubMenu {
  titulo: string;
  url: string;
  permissao?: string;
}

function montarMenuUsuario(processosNovos: number): IMenu[] {
  return [
    {
      icone: House,
      titulo: "Página Inicial",
      url: "/",
    },
    {
      icone: FolderOpen,
      titulo: "Processos",
      url: "/processos",
      badge: processosNovos > 0 ? processosNovos : undefined,
    },
    {
      icone: ClipboardList,
      titulo: "Gestão de Licenciamento",
      url: "/gestao-licenciamento",
    },
    {
      icone: BarChart3,
      titulo: "Relatórios",
      url: "/relatorios",
    },
  ];
}

const menuAdmin: IMenu[] = [
  {
    icone: AlertTriangle,
    titulo: "Dados faltantes",
    url: "/admin/dados-faltantes",
    permissao: "processos_ver_todos",
  },
  {
    icone: Users,
    titulo: "Usuários",
    url: "/usuarios",
    permissao: "usuario_buscar_tudo",
  },
  {
    icone: Lock,
    titulo: "Permissões",
    url: "/permissoes",
    permissao: "permissao_buscar_tudo",
  },
  {
    icone: BookLock,
    titulo: "Grupos de Permissão",
    url: "/grupos-permissao",
    permissao: "grupo_permissao_buscar_tudo",
  },
  {
    icone: Target,
    titulo: "Planejamento Orçamentário",
    url: "/admin/planejamento-orcamentario",
    permissao: "planejamento_orcamentario_editar",
  },
];

function montarMenuDev(usuarioDev: boolean): IMenu[] {
  const itens: IMenu[] = [];
  // Os logs só são gravados em desenvolvimento; a página exige Usuario.dev (requireDev).
  if (process.env.NODE_ENV === "development" && usuarioDev) {
    itens.push({ icone: Terminal, titulo: "Dev Logs", url: "/dev-logs" });
  }
  // Gate real (não é só NODE_ENV) — o flag Usuario.dev vale em qualquer ambiente.
  if (usuarioDev) {
    itens.push({
      icone: Calculator,
      titulo: "Cálculo OODC (teste)",
      url: "/dev-calculo-oodc",
    });
    itens.push({
      icone: ListChecks,
      titulo: "Auditoria de parcelas",
      url: "/dev-auditoria-parcelas",
    });
    itens.push({
      icone: HandCoins,
      titulo: "Cota de Solidariedade",
      url: "/dev-cota-solidariedade",
    });
  }
  return itens;
}

export default function Main({
  override = false,
  children,
  processosNovos = 0,
  usuarioDev = false,
  permissoes = [],
}: {
  override?: boolean;
  children?: ReactNode;
  processosNovos?: number;
  usuarioDev?: boolean;
  /** Chaves de permissão do usuário — o menu esconde o que ele não pode abrir. */
  permissoes?: string[];
}) {
  return override ? (
    children
  ) : (
    <NavigationGuardProvider>
      <SidebarProvider
        style={{ "--sidebar-width": "244px" } as CSSProperties}
        className="min-h-svh bg-app-background"
      >
        <AppSidebar
          data={{
            menuUsuario: filtrarMenu(montarMenuUsuario(processosNovos), permissoes, usuarioDev),
            menuAdmin: filtrarMenu(menuAdmin, permissoes, usuarioDev),
            menuDev: montarMenuDev(usuarioDev),
          }}
        />
        <SidebarInset className="min-w-0 bg-app-background">
          <div className="flex min-h-svh flex-col">
            <div className="flex items-center border-b border-border bg-app-background px-4 py-3 md:hidden">
              <SidebarTrigger className="-ml-1" />
              <span className="ml-2 text-sm font-semibold">
                Outorga Onerosa
              </span>
            </div>
            <div className="flex flex-1 flex-col">{children}</div>
          </div>
        </SidebarInset>
      </SidebarProvider>
    </NavigationGuardProvider>
  );
}
