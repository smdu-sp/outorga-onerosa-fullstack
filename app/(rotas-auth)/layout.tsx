import Main from "@/components/main";
import { permissoesDoUsuario, requireAuth, usuarioPermitido } from "@/lib/auth/session";
import { contarProcessosNovos } from "@/lib/server/processos";

export default async function RotasAuth({children}:{children: React.ReactNode}) {
    // requireAuth confere `status` e `dev` no banco: desativar alguém ou tirar a flag
    // de dev vale na hora, sem esperar o JWT expirar.
    const session = await requireAuth();

    const userId = session.usuario.sub;
    const usuarioDev = session.usuario.dev === true;
    const [podeVerContadorNovos, permissoes] = await Promise.all([
        usuarioPermitido(userId, 'parcelas_editar'),
        usuarioDev ? Promise.resolve([]) : permissoesDoUsuario(userId),
    ]);
    const processosNovos = podeVerContadorNovos ? await contarProcessosNovos() : 0;

    return (
        <Main processosNovos={processosNovos} usuarioDev={usuarioDev} permissoes={permissoes}>
            {children}
        </Main>
    );
}
