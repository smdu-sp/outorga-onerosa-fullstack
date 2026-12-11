/** Regras de acesso de lib/auth/session.ts contra o banco real (_test). */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '@/lib/prisma';
import { auth } from '@/lib/auth/auth';
import {
	garantirAcessoProcesso,
	permissoesDoUsuario,
	requireAuth,
	requireDevAcao,
	usuarioAtivo,
	usuarioPermitido,
} from '@/lib/auth/session';
import { criarGrupo, criarUsuario, sessaoDe } from './fabricas';

vi.mock('@/lib/auth/auth', () => ({ auth: vi.fn() }));
// redirect() do Next lança um erro especial; aqui basta reconhecer que redirecionou.
vi.mock('next/navigation', () => ({
	redirect: vi.fn((url: string) => {
		throw new Error(`REDIRECT:${url}`);
	}),
}));

const logarComo = (u: Parameters<typeof sessaoDe>[0]) => vi.mocked(auth).mockResolvedValue(sessaoDe(u) as never);

describe('usuarioPermitido', () => {
	it('nega quem não tem a permissão', async () => {
		const u = await criarUsuario();
		expect(await usuarioPermitido(u.id, 'usuario_criar')).toBe(false);
	});

	it('libera permissão direta e via grupo', async () => {
		const direto = await criarUsuario({ permissoes: ['usuario_criar'] });
		const grupo = await criarGrupo('CAP', ['processos_ver_todos']);
		const viaGrupo = await criarUsuario({ grupos: [grupo.id] });
		expect(await usuarioPermitido(direto.id, 'usuario_criar')).toBe(true);
		expect(await usuarioPermitido(viaGrupo.id, 'processos_ver_todos')).toBe(true);
		expect(await usuarioPermitido(viaGrupo.id, 'usuario_criar')).toBe(false);
	});

	it('dev tem acesso a qualquer permissão', async () => {
		const dev = await criarUsuario({ dev: true });
		expect(await usuarioPermitido(dev.id, 'qualquer_coisa')).toBe(true);
	});

	it('regressão: usuário desativado perde as permissões, mesmo sendo dev', async () => {
		const u = await criarUsuario({ dev: true, permissoes: ['usuario_criar'] });
		await prisma.usuario.update({ where: { id: u.id }, data: { status: false } });
		expect(await usuarioAtivo(u.id)).toBe(false);
		expect(await usuarioPermitido(u.id, 'usuario_criar')).toBe(false);
		expect(await permissoesDoUsuario(u.id)).toEqual([]);
	});

	it('permissoesDoUsuario junta diretas e de grupos, sem repetir', async () => {
		const grupo = await criarGrupo('DEUSO', ['monitoramento_editar', 'processos_ver_quitados']);
		const u = await criarUsuario({ grupos: [grupo.id], permissoes: ['monitoramento_editar', 'parcelas_editar'] });
		expect(await permissoesDoUsuario(u.id)).toEqual(['monitoramento_editar', 'parcelas_editar', 'processos_ver_quitados']);
	});
});

describe('requireAuth', () => {
	beforeEach(() => vi.mocked(auth).mockReset());

	it('sem sessão manda para o login', async () => {
		vi.mocked(auth).mockResolvedValue(null as never);
		await expect(requireAuth()).rejects.toThrow('REDIRECT:/login');
	});

	it('regressão: JWT ainda válido de usuário desativado é recusado', async () => {
		const u = await criarUsuario();
		logarComo(u);
		await prisma.usuario.update({ where: { id: u.id }, data: { status: false } });
		await expect(requireAuth()).rejects.toThrow('REDIRECT:/login');
	});

	it('regressão: flag dev vem do banco, não do JWT', async () => {
		const u = await criarUsuario({ dev: true });
		logarComo(u); // JWT emitido quando ainda era dev
		await prisma.usuario.update({ where: { id: u.id }, data: { dev: false } });
		const session = await requireAuth();
		expect(session.usuario.dev).toBe(false);
		await expect(requireDevAcao()).rejects.toThrow('Apenas desenvolvedores');
	});
});

describe('garantirAcessoProcesso (3 níveis)', () => {
	it('processos_ver_todos libera qualquer processo', async () => {
		const u = await criarUsuario({ permissoes: ['processos_ver_todos'] });
		await expect(garantirAcessoProcesso(u.id, { criado_por: 'outro', status_pagamento: 'EM_PAGAMENTO' })).resolves.toBeUndefined();
	});

	it('processos_ver_quitados libera só os quitados', async () => {
		const u = await criarUsuario({ permissoes: ['processos_ver_quitados'] });
		await expect(garantirAcessoProcesso(u.id, { status_pagamento: 'QUITADO' })).resolves.toBeUndefined();
		await expect(garantirAcessoProcesso(u.id, { status_pagamento: 'EM_PAGAMENTO' })).rejects.toThrow('Processo não encontrado.');
	});

	it('técnico vê só o que criou; erro não revela que o processo existe', async () => {
		const u = await criarUsuario();
		await expect(garantirAcessoProcesso(u.id, { criado_por: u.id })).resolves.toBeUndefined();
		await expect(garantirAcessoProcesso(u.id, { criado_por: 'outro' })).rejects.toThrow('Processo não encontrado.');
	});
});
