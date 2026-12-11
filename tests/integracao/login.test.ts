/** `authorize` do provider de credenciais (lib/auth/auth.config.ts), local e via LDAP. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '@/lib/prisma';
import { CODIGO_USUARIO_PENDENTE } from '@/lib/auth/erros';
import { autenticarLDAP, buscarUsuarioLDAP } from '@/lib/auth/ldap';
import authConfig from '@/lib/auth/auth.config';
import { criarUsuario } from './fabricas';

vi.mock('@/lib/auth/ldap', () => ({ autenticarLDAP: vi.fn(), buscarUsuarioLDAP: vi.fn() }));

type Authorize = (c: Record<string, string>) => Promise<unknown>;
// O provider Credentials guarda o authorize original em `options`.
const provider = authConfig.providers[0] as unknown as { options: { authorize: Authorize } };
const authorize: Authorize = (c) => provider.options.authorize(c);

describe('login', () => {
	const ambienteOriginal = process.env.ENVIRONMENT;
	afterEach(() => {
		process.env.ENVIRONMENT = ambienteOriginal;
		vi.mocked(autenticarLDAP).mockReset();
		vi.mocked(buscarUsuarioLDAP).mockReset();
	});

	describe('ENVIRONMENT=local', () => {
		beforeEach(() => {
			process.env.ENVIRONMENT = 'local';
		});

		it('usuário ativo entra (por login ou por e-mail)', async () => {
			const u = await criarUsuario({ dev: true });
			expect(await authorize({ login: u.login, senha: 'x' })).toMatchObject({ id: u.id, dev: true });
			expect(await authorize({ login: u.email, senha: 'x' })).toMatchObject({ id: u.id });
		});

		it('usuário desconhecido não entra', async () => {
			expect(await authorize({ login: 'ninguem', senha: 'x' })).toBeNull();
		});

		it('usuário inativo recebe o código de pendente', async () => {
			const u = await criarUsuario({ status: false });
			await expect(authorize({ login: u.login, senha: 'x' })).rejects.toMatchObject({ code: CODIGO_USUARIO_PENDENTE });
		});
	});

	describe('via LDAP', () => {
		beforeEach(() => {
			process.env.ENVIRONMENT = 'prod';
		});

		it('senha errada não entra e não revela se a conta está pendente', async () => {
			const u = await criarUsuario({ status: false });
			vi.mocked(autenticarLDAP).mockResolvedValue(false);
			expect(await authorize({ login: u.login, senha: 'errada' })).toBeNull();
			expect(buscarUsuarioLDAP).not.toHaveBeenCalled();
		});

		it('primeiro acesso cria o usuário pendente e avisa', async () => {
			vi.mocked(autenticarLDAP).mockResolvedValue(true);
			vi.mocked(buscarUsuarioLDAP).mockResolvedValue({ nome: 'Pessoa Nova', email: 'nova@prefeitura.sp.gov.br' });
			await expect(authorize({ login: 'd111111', senha: 's' })).rejects.toMatchObject({ code: CODIGO_USUARIO_PENDENTE });
			expect(await prisma.usuario.findUnique({ where: { login: 'd111111' } })).toMatchObject({ nome: 'Pessoa Nova', status: false });
		});

		it('usuário ativo entra e tem nome/e-mail atualizados pelo LDAP', async () => {
			const u = await criarUsuario({ login: 'd222222' });
			vi.mocked(autenticarLDAP).mockResolvedValue(true);
			vi.mocked(buscarUsuarioLDAP).mockResolvedValue({ nome: 'Nome Novo', email: 'novo@prefeitura.sp.gov.br' });
			expect(await authorize({ login: 'd222222', senha: 's' })).toMatchObject({ id: u.id });
			expect(await prisma.usuario.findUniqueOrThrow({ where: { id: u.id } })).toMatchObject({ nome: 'Nome Novo' });
		});
	});
});
