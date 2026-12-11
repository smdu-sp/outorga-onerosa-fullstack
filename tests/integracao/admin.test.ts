/** Telas de administração: lib/server (usuários, permissões, grupos) e as Server Actions que as protegem. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '@/lib/prisma';
import { auth } from '@/lib/auth/auth';
import { buscarUsuarioLDAP } from '@/lib/auth/ldap';
import { buscarNovoUsuario, buscarTodosUsuarios, listaCompletaUsuarios } from '@/lib/server/usuarios';
import { buscarTodasPermissoes, criarPermissao, listaCompletaPermissoes } from '@/lib/server/permissoes';
import { listaCompletaGrupos } from '@/lib/server/grupos-permissao';
import * as permissoesActions from '@/services/permissoes';
import * as usuarioActions from '@/services/usuario';
import { criarGrupo, criarUsuario, garantirPermissoes, sessaoDe } from './fabricas';

vi.mock('@/lib/auth/auth', () => ({ auth: vi.fn() }));
vi.mock('@/lib/auth/ldap', () => ({ autenticarLDAP: vi.fn(), buscarUsuarioLDAP: vi.fn() }));
// As actions chamam revalidatePath/updateTag em alguns fluxos; fora do Next viram no-op.
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn(), updateTag: vi.fn() }));

const logarComo = (u: Parameters<typeof sessaoDe>[0]) => vi.mocked(auth).mockResolvedValue(sessaoDe(u) as never);

describe('usuários', () => {
	it('regressão: buscar um login desativado NÃO o reativa', async () => {
		const u = await criarUsuario({ login: 'd111111', status: false });
		await expect(buscarNovoUsuario('d111111')).rejects.toThrow('aguarda ativação');
		expect((await prisma.usuario.findUniqueOrThrow({ where: { id: u.id } })).status).toBe(false);
	});

	it('buscarNovoUsuario recusa login ativo e consulta o LDAP para login novo', async () => {
		await criarUsuario({ login: 'd222222' });
		await expect(buscarNovoUsuario('d222222')).rejects.toThrow('Login já cadastrado.');
		vi.mocked(buscarUsuarioLDAP).mockResolvedValue({ nome: 'Pessoa Nova', email: 'nova@prefeitura.sp.gov.br' });
		await expect(buscarNovoUsuario('d333333')).resolves.toMatchObject({ login: 'd333333', nome: 'Pessoa Nova' });
	});

	it('regressão: listas completas vazias devolvem [] em vez de erro', async () => {
		await expect(listaCompletaUsuarios()).resolves.toEqual([]);
		await expect(listaCompletaPermissoes()).resolves.toEqual([]);
		await expect(listaCompletaGrupos()).resolves.toEqual([]);
	});

	it('busca por nome, login ou e-mail', async () => {
		await criarUsuario({ login: 'd444444', nome: 'Maria Souza' });
		await criarUsuario({ login: 'd555555', nome: 'João Lima' });
		expect((await buscarTodosUsuarios(1, 10, 'Maria')).data.map((u) => u.login)).toEqual(['d444444']);
		expect((await buscarTodosUsuarios(1, 10, 'd555')).data.map((u) => u.nome)).toEqual(['João Lima']);
	});
});

describe('permissões', () => {
	it('regressão: criar com grupos vincula os grupos escolhidos e o Administrador', async () => {
		const admin = await criarGrupo('Administrador');
		const cap = await criarGrupo('CAP');
		const criada = await criarPermissao({ nome: 'Exportar', permissao: 'relatorio_exportar', grupos: [cap.id] });
		const grupos = await prisma.grupoPermissao.findMany({ where: { permissoes: { some: { id: criada.id } } } });
		expect(grupos.map((g) => g.id).sort()).toEqual([admin.id, cap.id].sort());
	});

	it('busca também pela chave e corrige página além do fim', async () => {
		await garantirPermissoes(['processos_ver_todos', 'parcelas_editar', 'usuario_criar']);
		expect((await buscarTodasPermissoes(1, 10, 'parcelas')).data.map((p) => p.permissao)).toEqual(['parcelas_editar']);
		const alem = await buscarTodasPermissoes(99, 2);
		expect(alem).toMatchObject({ total: 3, pagina: 2, limite: 2 });
		expect(alem.data).toHaveLength(1);
	});
});

describe('Server Actions', () => {
	beforeEach(() => vi.mocked(auth).mockReset());

	it('criar permissão sem a permissão "permissao_criar" é recusado', async () => {
		logarComo(await criarUsuario());
		const resp = await permissoesActions.criar({ nome: 'X', permissao: 'x_y' });
		expect(resp).toMatchObject({ ok: false, error: 'Sem permissão para esta operação.' });
		expect(await prisma.permissao.findUnique({ where: { permissao: 'x_y' } })).toBeNull();
	});

	it('criar permissão com a permissão funciona', async () => {
		logarComo(await criarUsuario({ permissoes: ['permissao_criar'] }));
		const resp = await permissoesActions.criar({ nome: 'X', permissao: 'x_y' });
		expect(resp.ok).toBe(true);
	});

	it('quem tem usuario_atualizar mas não é dev não consegue conceder dev', async () => {
		logarComo(await criarUsuario({ permissoes: ['usuario_atualizar'] }));
		const alvo = await criarUsuario();
		const resp = await usuarioActions.atualizar(alvo.id, { dev: true });
		expect(resp.ok).toBe(false);
		expect((await prisma.usuario.findUniqueOrThrow({ where: { id: alvo.id } })).dev).toBe(false);
	});

	it('dev concede dev', async () => {
		logarComo(await criarUsuario({ dev: true }));
		const alvo = await criarUsuario();
		const resp = await usuarioActions.atualizar(alvo.id, { dev: true });
		expect(resp.ok).toBe(true);
		expect((await prisma.usuario.findUniqueOrThrow({ where: { id: alvo.id } })).dev).toBe(true);
	});
});
