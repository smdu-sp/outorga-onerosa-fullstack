/** Fábricas de dados para os testes de integração (banco _test, esvaziado a cada teste). */
import { prisma } from '@/lib/prisma';
import type { Session } from 'next-auth';

let seq = 0;

/** Garante que as chaves de permissão existem (upsert) e devolve os registros. */
export async function garantirPermissoes(chaves: string[]) {
	return Promise.all(
		chaves.map((permissao) =>
			prisma.permissao.upsert({ where: { permissao }, update: {}, create: { permissao, nome: permissao } }),
		),
	);
}

export async function criarGrupo(nome: string, permissoes: string[] = []) {
	const registros = await garantirPermissoes(permissoes);
	return prisma.grupoPermissao.create({
		data: { nome, permissoes: { connect: registros.map(({ id }) => ({ id })) } },
	});
}

export async function criarUsuario(
	dados: Partial<{ login: string; nome: string; status: boolean; dev: boolean; permissoes: string[]; grupos: string[] }> = {},
) {
	seq++;
	const login = dados.login ?? `u${String(seq).padStart(6, '0')}`;
	const permissoes = await garantirPermissoes(dados.permissoes ?? []);
	return prisma.usuario.create({
		data: {
			login,
			nome: dados.nome ?? `Usuário ${login}`,
			email: `${login}@teste.local`,
			status: dados.status ?? true,
			dev: dados.dev ?? false,
			permissoes: { connect: permissoes.map(({ id }) => ({ id })) },
			grupos: { connect: (dados.grupos ?? []).map((id) => ({ id })) },
		},
	});
}

/** Sessão NextAuth como a que o JWT entregaria para este usuário. */
export function sessaoDe(usuario: { id: string; nome: string; login: string; email: string; dev: boolean }): Session {
	return {
		id: usuario.id,
		expires: new Date(Date.now() + 3_600_000).toISOString(),
		usuario: { sub: usuario.id, nome: usuario.nome, login: usuario.login, email: usuario.email, status: 1, dev: usuario.dev },
	} as unknown as Session;
}
