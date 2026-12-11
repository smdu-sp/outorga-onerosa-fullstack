import { expect, test, type Page } from '@playwright/test';
import { ARMAZENAMENTO, NOME_COOKIE_CONSENTIMENTO } from '@/lib/privacidade/cookies';
import { USUARIOS } from './usuarios';

// Sem consentirCookies(): aqui o navegador começa "zerado", como na primeira visita real.

const NECESSARIOS = new Set(ARMAZENAMENTO.filter((i) => i.categoria === 'necessario').map((i) => i.nome));

const banner = (page: Page) => page.getByRole('region', { name: 'Aviso de cookies' });

async function cookiesNaoNecessarios(page: Page) {
	return (await page.context().cookies()).map((c) => c.name).filter((n) => !NECESSARIOS.has(n));
}

async function consentimentoGravado(page: Page) {
	const c = (await page.context().cookies()).find((x) => x.name === NOME_COOKIE_CONSENTIMENTO);
	return c ? JSON.parse(decodeURIComponent(c.value)) : null;
}

async function logarSemPreset(page: Page) {
	await page.getByLabel('Login ou e-mail').fill(USUARIOS.comum.login);
	await page.getByLabel('Senha').fill('senha-qualquer');
	await page.getByRole('button', { name: 'Entrar' }).click();
	await expect(page.getByRole('heading', { name: 'Painel operacional' })).toBeVisible();
}

async function abrirLogin(page: Page) {
	await page.goto('/login');
	await page.waitForLoadState('networkidle');
}

test('primeira visita: banner aparece e nada além do necessário é gravado', async ({ page }) => {
	await abrirLogin(page);
	await expect(banner(page)).toBeVisible();
	await expect(banner(page).getByRole('link', { name: 'Aviso de Privacidade' })).toBeVisible();
	await expect(banner(page).getByRole('link', { name: 'Política de Cookies' })).toBeVisible();

	// Trocar o tema antes de escolher não pode deixar nada no localStorage.
	await page.getByRole('button', { name: 'Toggle theme' }).click();
	await page.getByRole('menuitem', { name: 'Escuro' }).click();
	await expect(page.locator('html')).toHaveClass(/dark/);
	expect(await page.evaluate(() => localStorage.getItem('theme'))).toBeNull();
	expect(await cookiesNaoNecessarios(page)).toEqual([]);
});

test('rejeitar não necessários: escolha registrada e sidebar não grava cookie', async ({ page }) => {
	await abrirLogin(page);
	await banner(page).getByRole('button', { name: 'Rejeitar não necessários' }).click();
	await expect(banner(page)).toBeHidden();
	expect((await consentimentoGravado(page)).categorias).toEqual({ funcional: false, analitico: false });

	await logarSemPreset(page);
	await expect(banner(page)).toBeHidden();
	await page.getByRole('button', { name: 'Toggle Sidebar' }).first().click();
	expect(await cookiesNaoNecessarios(page)).toEqual([]);
});

test('botão de configuração reabre o nível 2 e permite mudar a escolha depois', async ({ page }) => {
	await abrirLogin(page);
	await banner(page).getByRole('button', { name: 'Rejeitar não necessários' }).click();
	await logarSemPreset(page);

	await page.getByRole('button', { name: 'Configurações de cookies' }).click();
	const painel = page.getByRole('dialog', { name: 'Configurações de cookies' });
	await expect(painel.getByRole('switch', { name: 'Estritamente necessários' })).toBeDisabled();
	await painel.getByRole('switch', { name: 'Funcionais' }).click();
	await painel.getByRole('button', { name: 'Salvar preferências' }).click();
	await expect(painel).toBeHidden();
	expect((await consentimentoGravado(page)).categorias.funcional).toBe(true);

	await page.getByRole('button', { name: 'Toggle Sidebar' }).first().click();
	await expect.poll(() => cookiesNaoNecessarios(page)).toEqual(['sidebar_state']);

	// Voltar atrás apaga o cookie funcional.
	await page.getByRole('button', { name: 'Configurações de cookies' }).click();
	await painel.getByRole('button', { name: 'Rejeitar não necessários' }).click();
	await expect.poll(() => cookiesNaoNecessarios(page)).toEqual([]);
});

test('nível 1 → configurar → aceitar todos', async ({ page }) => {
	await abrirLogin(page);
	await banner(page).getByRole('button', { name: 'Configurar' }).click();
	const painel = page.getByRole('dialog', { name: 'Configurações de cookies' });
	await painel.getByRole('button', { name: 'Aceitar todos' }).click();
	expect((await consentimentoGravado(page)).categorias).toEqual({ funcional: true, analitico: true });
	await expect(banner(page)).toBeHidden();
});

test('Aviso de Privacidade e Política de Cookies abrem sem login e com login', async ({ page }) => {
	await page.goto('/privacidade');
	await expect(page.getByRole('heading', { name: 'Aviso de Privacidade', level: 1 })).toBeVisible();
	await page.goto('/cookies');
	await expect(page.getByRole('heading', { name: 'Política de Cookies', level: 1 })).toBeVisible();
	await expect(page.getByRole('cell', { name: NOME_COOKIE_CONSENTIMENTO })).toBeVisible();

	// O botão da política abre o mesmo painel do banner.
	await page.waitForLoadState('networkidle');
	await page.getByRole('button', { name: 'Alterar preferências de cookies' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Rejeitar não necessários' }).click();

	await abrirLogin(page);
	await logarSemPreset(page);
	await page.getByRole('button', { name: /Caio Comum/ }).click();
	await page.getByRole('menuitem', { name: 'Aviso de Privacidade' }).click();
	await expect(page).toHaveURL(/\/privacidade$/);
	await expect(page.getByRole('heading', { name: 'Aviso de Privacidade', level: 1 })).toBeVisible();
});
