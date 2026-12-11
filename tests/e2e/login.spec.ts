import { expect, test } from '@playwright/test';
import { entrar, entrarComSucesso, menu } from './ajuda';
import { USUARIOS } from './usuarios';

test('rotas autenticadas redirecionam para o login', async ({ page }) => {
	await page.goto('/usuarios');
	await expect(page).toHaveURL(/\/login/);
});

test('usuário desconhecido vê erro de credenciais', async ({ page }) => {
	await entrar(page, 'naoexis');
	await expect(page.getByText('Login ou senha inválidos')).toBeVisible();
	await expect(page).toHaveURL(/\/login/);
});

test('usuário pendente vê o aviso de autorização', async ({ page }) => {
	await entrar(page, USUARIOS.pendente.login);
	await expect(page.getByText('Acesso aguardando autorização')).toBeVisible();
});

test('login, "Minha conta" e sair', async ({ page }) => {
	await entrarComSucesso(page, USUARIOS.comum.login);
	await menu(page).getByRole('button', { name: /Caio Comum/ }).click();
	await page.getByRole('menuitem', { name: 'Minha conta' }).click();
	await expect(page).toHaveURL(/\/perfil$/);
	await expect(page.getByRole('heading', { name: 'Perfil' })).toBeVisible();

	await menu(page).getByRole('button', { name: /Caio Comum/ }).click();
	await page.getByRole('menuitem', { name: 'Sair' }).click();
	await expect(page).toHaveURL(/\/login/);
});
