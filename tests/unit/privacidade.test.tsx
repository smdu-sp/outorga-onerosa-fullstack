import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GerenciadorCookies } from '@/components/privacidade/gerenciador-cookies';
import { PRIVACIDADE, camposPendentes } from '@/lib/privacidade/config';
import { ARMAZENAMENTO, CATEGORIAS, NOME_COOKIE_CONSENTIMENTO } from '@/lib/privacidade/cookies';
import {
	aceitarTodos,
	interpretarConsentimento,
	lerConsentimento,
	rejeitarNaoNecessarios,
	salvarConsentimento,
	temConsentimento,
} from '@/lib/privacidade/consentimento';

function limparNavegador() {
	for (const c of document.cookie.split(';')) {
		const nome = c.split('=')[0].trim();
		if (nome) document.cookie = `${nome}=; path=/; max-age=0`;
	}
	localStorage.clear();
}

beforeEach(limparNavegador);
afterEach(() => {
	cleanup();
	limparNavegador();
});

describe('interpretarConsentimento', () => {
	const valido = { versao: PRIVACIDADE.versaoPolitica, data: '2026-01-01T00:00:00.000Z', categorias: { funcional: true, analitico: false } };

	it('aceita o formato gravado', () => {
		expect(interpretarConsentimento(encodeURIComponent(JSON.stringify(valido)))).toEqual(valido);
	});

	it('ignora ausente, inválido e de outra versão da política', () => {
		expect(interpretarConsentimento(null)).toBeNull();
		expect(interpretarConsentimento('lixo{')).toBeNull();
		expect(interpretarConsentimento(encodeURIComponent(JSON.stringify({ ...valido, versao: PRIVACIDADE.versaoPolitica - 1 })))).toBeNull();
	});

	it('só considera true explícito', () => {
		const raw = encodeURIComponent(JSON.stringify({ ...valido, categorias: { funcional: 'sim' } }));
		expect(interpretarConsentimento(raw)?.categorias).toEqual({ funcional: false, analitico: false });
	});
});

describe('consentimento no navegador', () => {
	it('antes da escolha: só os necessários', () => {
		expect(lerConsentimento()).toBeNull();
		expect(temConsentimento('necessario')).toBe(true);
		expect(temConsentimento('funcional')).toBe(false);
		expect(temConsentimento('analitico')).toBe(false);
	});

	it('aceitar todos libera as categorias opcionais', () => {
		aceitarTodos();
		expect(document.cookie).toContain(NOME_COOKIE_CONSENTIMENTO);
		expect(temConsentimento('funcional')).toBe(true);
		expect(temConsentimento('analitico')).toBe(true);
	});

	it('rejeitar apaga o que as categorias recusadas já tinham gravado', () => {
		localStorage.setItem('theme', 'dark');
		localStorage.setItem('__dev_geosampa_logs', '[]');
		document.cookie = 'sidebar_state=true; path=/';
		rejeitarNaoNecessarios();
		expect(localStorage.getItem('theme')).toBeNull();
		expect(localStorage.getItem('__dev_geosampa_logs')).toBeNull();
		expect(document.cookie).not.toContain('sidebar_state');
		expect(temConsentimento('funcional')).toBe(false);
	});

	it('escolha por categoria pode ser alterada depois', () => {
		salvarConsentimento({ funcional: true, analitico: false });
		expect(temConsentimento('funcional')).toBe(true);
		salvarConsentimento({ funcional: false, analitico: false });
		expect(temConsentimento('funcional')).toBe(false);
		expect(lerConsentimento()?.data).toMatch(/^\d{4}-\d{2}-\d{2}T/);
	});
});

describe('inventário e configuração', () => {
	it('nomes únicos e categorias conhecidas', () => {
		const nomes = ARMAZENAMENTO.map((i) => i.nome);
		expect(new Set(nomes).size).toBe(nomes.length);
		for (const i of ARMAZENAMENTO) {
			expect(Object.keys(CATEGORIAS)).toContain(i.categoria);
			expect(i.finalidade.length).toBeGreaterThan(5);
		}
	});

	it('o cookie de consentimento é estritamente necessário', () => {
		expect(ARMAZENAMENTO.find((i) => i.nome === NOME_COOKIE_CONSENTIMENTO)?.categoria).toBe('necessario');
	});

	it('camposPendentes aponta o que falta preencher', () => {
		const pend = camposPendentes({
			...PRIVACIDADE,
			encarregado: { nome: 'Fulano', email: 'PENDENTE' },
			controlador: { ...PRIVACIDADE.controlador, endereco: 'Rua X' },
			canalTitular: 'x',
			baseLegal: 'y',
			retencao: 'z',
		});
		expect(pend).toEqual(['encarregado.email']);
	});
});

describe('GerenciadorCookies', () => {
	it('nível 1: mostra o banner e some após rejeitar, deixando o botão de configuração', () => {
		render(<GerenciadorCookies />);
		expect(screen.getByRole('region', { name: 'Aviso de cookies' })).toBeTruthy();
		fireEvent.click(screen.getByRole('button', { name: 'Rejeitar não necessários' }));
		expect(screen.queryByRole('region', { name: 'Aviso de cookies' })).toBeNull();
		expect(screen.getByRole('button', { name: 'Configurações de cookies' })).toBeTruthy();
		expect(temConsentimento('funcional')).toBe(false);
	});

	it('nível 2: botão reabre o painel e salva a escolha por categoria', () => {
		rejeitarNaoNecessarios();
		render(<GerenciadorCookies />);
		fireEvent.click(screen.getByRole('button', { name: 'Configurações de cookies' }));
		const necessarios = screen.getByRole('switch', { name: 'Estritamente necessários' });
		expect(necessarios.hasAttribute('disabled')).toBe(true);
		const funcionais = screen.getByRole('switch', { name: 'Funcionais' });
		expect(funcionais.getAttribute('aria-checked')).toBe('false');
		fireEvent.click(funcionais);
		fireEvent.click(screen.getByRole('button', { name: 'Salvar preferências' }));
		expect(temConsentimento('funcional')).toBe(true);
		expect(temConsentimento('analitico')).toBe(false);
	});
});

describe('verificar-privacidade.mjs', () => {
	it('não aponta pendência técnica neste projeto (só os dados do Encarregado)', () => {
		const raiz = path.resolve(__dirname, '../..');
		const saida = execFileSync(process.execPath, [path.join(raiz, 'scripts/verificar-privacidade.mjs'), raiz], { encoding: 'utf8' });
		for (const item of ['a) Aviso de Privacidade', 'b) Política de Cookies', 'nível 1', 'nível 2', 'd) Botão de configuração', '3) Aceitar']) {
			const linha = saida.split('\n').find((l) => l.includes(item));
			expect(linha, item).toContain('OK');
		}
		expect(saida).not.toContain('| ⚠️ ATENÇÃO |');
	});
});
