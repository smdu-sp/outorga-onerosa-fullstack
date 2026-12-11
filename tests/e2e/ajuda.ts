import { expect, test, type Page } from '@playwright/test';
import { PRIVACIDADE } from '@/lib/privacidade/config';
import { NOME_COOKIE_CONSENTIMENTO } from '@/lib/privacidade/cookies';

/**
 * Grava uma escolha de cookies no navegador do teste, para o banner não cobrir a tela.
 * (O fluxo do banner em si é testado em privacidade.spec.ts.)
 */
export async function consentirCookies(page: Page, funcional = true) {
	const valor = { versao: PRIVACIDADE.versaoPolitica, data: new Date().toISOString(), categorias: { funcional, analitico: false } };
	const baseURL = test.info().project.use.baseURL!;
	await page.context().addCookies([{ name: NOME_COOKIE_CONSENTIMENTO, value: encodeURIComponent(JSON.stringify(valor)), url: baseURL }]);
}

export async function entrar(page: Page, login: string) {
	await consentirCookies(page);
	await page.goto('/login');
	// Espera a hidratação: clicar antes disso envia o form nativo sem o token CSRF.
	await page.waitForLoadState('networkidle');
	await page.getByLabel('Login ou e-mail').fill(login);
	await page.getByLabel('Senha').fill('senha-qualquer');
	await page.getByRole('button', { name: 'Entrar' }).click();
}

export async function entrarComSucesso(page: Page, login: string) {
	await entrar(page, login);
	await expect(page).toHaveURL(/\/$/);
	await expect(page.getByRole('heading', { name: 'Painel operacional' })).toBeVisible();
}

/** Sidebar: links do menu lateral (escopo evita pegar links do conteúdo). */
export function menu(page: Page) {
	return page.locator('[data-sidebar="sidebar"]').first();
}
