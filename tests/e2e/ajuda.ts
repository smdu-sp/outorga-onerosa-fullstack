import { expect, type Page } from '@playwright/test';
export async function entrar(page: Page, login: string) {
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
