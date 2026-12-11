import { expect, test } from '@playwright/test';
import { entrarComSucesso, menu } from './ajuda';
import { USUARIOS } from './usuarios';

test('regressão: usuário comum não vê a seção Administração nem abre /usuarios', async ({ page }) => {
	await entrarComSucesso(page, USUARIOS.comum.login);
	await expect(menu(page).getByText('Administração')).toHaveCount(0);
	await expect(menu(page).getByRole('link', { name: 'Usuários' })).toHaveCount(0);
	await expect(menu(page).getByRole('link', { name: 'Dados faltantes' })).toHaveCount(0);
	// Itens sem permissão continuam visíveis.
	await expect(menu(page).getByRole('link', { name: 'Relatórios' })).toBeVisible();

	await page.goto('/usuarios');
	await expect(page).toHaveURL(/\/$/);
});

test('administrador vê os itens de Administração, mas não os de Dev', async ({ page }) => {
	await entrarComSucesso(page, USUARIOS.admin.login);
	for (const item of ['Dados faltantes', 'Usuários', 'Permissões', 'Grupos de Permissão', 'Planejamento Orçamentário']) {
		await expect(menu(page).getByRole('link', { name: item })).toBeVisible();
	}
	await expect(menu(page).getByText('Desenvolvimento')).toHaveCount(0);
	await page.goto('/dev-logs');
	await expect(page).toHaveURL(/\/$/);
});

test('dev vê a seção Desenvolvimento e abre Dev Logs', async ({ page }) => {
	await entrarComSucesso(page, USUARIOS.dev.login);
	await expect(menu(page).getByRole('link', { name: 'Auditoria de parcelas' })).toBeVisible();
	await menu(page).getByRole('link', { name: 'Dev Logs' }).click();
	await expect(page.getByRole('heading', { name: 'Dev Logs' })).toBeVisible();
	await expect(page.getByText('Nenhum log registrado')).toBeVisible();
});
