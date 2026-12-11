import { PageShell } from "@/components/page-shell";
import { requireDev } from "@/lib/auth/session";
import { DevLogsCliente } from "./_components/dev-logs-cliente";

/** Só usuários com `Usuario.dev` — os logs podem conter dados de integrações. */
export default async function DevLogsPage() {
  await requireDev();
  return (
    <PageShell>
      <DevLogsCliente />
    </PageShell>
  );
}
