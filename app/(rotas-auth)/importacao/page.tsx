import { PageHeader, PageShell, SectionCard } from "@/components/page-shell";
import { requirePermissaoPagina } from "@/lib/auth/session";
import { Upload } from "lucide-react";
import FormImportacao from "./_components/form-importacao";

export default async function Importacao() {
    await requirePermissaoPagina("processos_importar");
    return (
        <PageShell max="narrow">
            <PageHeader icon={Upload} title="Importação" />
            <SectionCard>
                <FormImportacao />
            </SectionCard>
        </PageShell>
    );
}
