import { auth } from '@/lib/auth/auth';
import { prisma } from '@/lib/prisma';
import type { Session } from 'next-auth';
import { redirect } from 'next/navigation';

/** Sessão válida = JWT com usuário autenticado (mesmo critério em todos os layouts). */
export function sessaoValida(session: Session | null | undefined): session is Session {
	return Boolean(session?.usuario?.sub);
}

/**
 * O JWT continua válido depois que um admin desativa o usuário — por isso toda
 * rota autenticada confere `status` no banco, e não só o cookie.
 */
export async function usuarioAtivo(userId: string): Promise<boolean> {
	return (await situacaoNoBanco(userId))?.status === true;
}

async function situacaoNoBanco(userId: string) {
	if (!userId) return null;
	return prisma.usuario.findUnique({ where: { id: userId }, select: { status: true, dev: true } });
}

/** Sessão válida E usuário ainda ativo no banco. */
export async function sessaoAtiva(session: Session | null | undefined): Promise<boolean> {
	return sessaoValida(session) && (await usuarioAtivo(session.usuario.sub));
}

/**
 * Sessão de um usuário ativo, com `usuario.dev` lido do BANCO (não do JWT): tirar a
 * flag de dev ou desativar alguém vale na próxima requisição, sem esperar o token expirar.
 */
export async function requireAuth() {
	const session = await auth();
	if (!sessaoValida(session)) redirect('/login');
	const situacao = await situacaoNoBanco(session.usuario.sub);
	if (!situacao?.status) redirect('/login');
	session.usuario.dev = situacao.dev;
	return session;
}

/** Usuário ativo com a permissão (direta ou via grupo) — ou dev, que tem acesso total. */
export async function usuarioPermitido(
	userId: string,
	permissao: string,
): Promise<boolean> {
	if (!userId || !permissao) return false;
	const usuario = await prisma.usuario.findFirst({
		where: {
			id: userId,
			status: true,
			OR: [
				{ permissoes: { some: { permissao } } },
				{ grupos: { some: { permissoes: { some: { permissao } } } } },
				{ dev: true },
			],
		},
		select: { id: true },
	});
	return !!usuario;
}

/**
 * Todas as chaves de permissão do usuário (diretas + via grupos). Usado pelo menu
 * para esconder o que o usuário não pode abrir. Dev não precisa: vê tudo.
 */
export async function permissoesDoUsuario(userId: string): Promise<string[]> {
	if (!userId) return [];
	const usuario = await prisma.usuario.findFirst({
		where: { id: userId, status: true },
		select: {
			permissoes: { select: { permissao: true } },
			grupos: { select: { permissoes: { select: { permissao: true } } } },
		},
	});
	if (!usuario) return [];
	const chaves = new Set(usuario.permissoes.map((p) => p.permissao));
	for (const g of usuario.grupos) for (const p of g.permissoes) chaves.add(p.permissao);
	return [...chaves].sort();
}

/** Para páginas (Server Components): sem permissão, volta para a página inicial. */
export async function requirePermissaoPagina(permissao: string) {
	const session = await requireAuth();
	if (!(await usuarioPermitido(session.usuario.sub, permissao))) redirect('/');
	return session;
}

export async function requirePermissao(permissao: string) {
	const session = await requireAuth();
	const permitido = await usuarioPermitido(session.usuario.sub, permissao);
	if (!permitido) {
		throw new Error('Sem permissão para esta operação.');
	}
	return session;
}

/**
 * Gate para módulos só de DEV (ex.: `/dev-calculo-oodc`) — usa o flag real por
 * usuário (`Usuario.dev`), não `NODE_ENV`, então continua valendo em produção.
 */
export async function requireDev() {
	const session = await requireAuth();
	if (!session.usuario.dev) redirect('/');
	return session;
}

/**
 * Igual a requireDev(), mas para Server Actions: lança erro normal em vez de
 * redirecionar (redirect() dentro de um try/catch de action quebraria o fluxo —
 * o catch engoliria o NEXT_REDIRECT e viraria um toast de erro em vez de navegar).
 */
export async function requireDevAcao() {
	const session = await requireAuth();
	if (!session.usuario.dev) throw new Error('Apenas desenvolvedores podem executar esta ação.');
	return session;
}

/**
 * Garante que o usuário pode acessar um processo específico, em 3 níveis:
 * 1. "processos_ver_todos" (CAP/FUNDURB-GAB/Admin) — libera qualquer processo.
 * 2. "processos_ver_quitados" (DEUSO) — libera só se o processo estiver QUITADO.
 * 3. Criador do processo (Técnico) — libera só o que ele mesmo abriu.
 * Lança erro genérico para não vazar a existência do processo a quem não tem acesso.
 */
export async function garantirAcessoProcesso(
	userId: string,
	processo: { criado_por?: string | null; status_pagamento?: string | null },
) {
	if (await usuarioPermitido(userId, 'processos_ver_todos')) return;
	if (await usuarioPermitido(userId, 'processos_ver_quitados')) {
		if (processo.status_pagamento === 'QUITADO') return;
		throw new Error('Processo não encontrado.');
	}
	if (processo.criado_por && processo.criado_por === userId) return;
	throw new Error('Processo não encontrado.');
}
