import { expect, test } from '@playwright/test';
import { entrarComSucesso } from './ajuda';
import { USUARIOS } from './usuarios';

test('regressão: CRUD de permissão atualiza a lista sem recarregar e o modal fecha', async ({ page }) => {
	await entrarComSucesso(page, USUARIOS.admin.login);
	await page.goto('/permissoes');

	await page.getByRole('button', { name: 'Nova permissão' }).click();
	const dialogo = page.getByRole('dialog');
	await dialogo.getByLabel('Nome').fill('Relatórios — exportar');
	await dialogo.getByLabel('Chave').fill('relatorio_exportar');
	await dialogo.getByRole('button', { name: 'Adicionar' }).click();
	await expect(dialogo).toBeHidden();

	await page.getByLabel('Buscar por nome ou chave').fill('relatorio_exportar');
	const linha = page.getByRole('row', { name: /relatorio_exportar/ });
	await expect(linha).toBeVisible();

	await linha.getByRole('button', { name: 'Editar Relatórios — exportar' }).click();
	await page.getByRole('dialog').getByLabel('Nome').fill('Relatórios — exportar planilha');
	await page.getByRole('dialog').getByRole('button', { name: 'Atualizar' }).click();
	await expect(page.getByRole('dialog')).toBeHidden();
	await expect(page.getByRole('row', { name: /exportar planilha/ })).toBeVisible();

	await page.getByRole('button', { name: 'Excluir Relatórios — exportar planilha' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Deletar' }).click();
	await expect(page.getByRole('row', { name: /relatorio_exportar/ })).toHaveCount(0);
});

test('validação de chave de permissão no formulário', async ({ page }) => {
	await entrarComSucesso(page, USUARIOS.admin.login);
	await page.goto('/permissoes');
	await page.getByRole('button', { name: 'Nova permissão' }).click();
	await page.getByRole('dialog').getByLabel('Nome').fill('Inválida');
	await page.getByRole('dialog').getByLabel('Chave').fill('Chave Com Espaço');
	await page.getByRole('dialog').getByRole('button', { name: 'Adicionar' }).click();
	await expect(page.getByText(/Use só letras minúsculas/)).toBeVisible();
});

test('regressão: trocar o limite da paginação volta para a página 1', async ({ page }) => {
	await entrarComSucesso(page, USUARIOS.admin.login);
	// 25 permissões no global-setup → 5 páginas de 5.
	await page.goto('/permissoes?pagina=3&limite=5');
	// Escopo na <nav>: durante o streaming o Suspense pode ter duas cópias da lista por um instante.
	const paginacao = page.getByRole('navigation', { name: 'pagination' });
	await expect(paginacao.getByText('11 a 15 de 25', { exact: true })).toBeVisible();

	await page.getByRole('combobox', { name: 'Registros por página' }).click();
	await page.getByRole('option', { name: '50' }).click();
	await expect(page).toHaveURL(/pagina=1&limite=50/);
	await expect(paginacao.getByText('1 a 25 de 25', { exact: true })).toBeVisible();
});

test('busca de usuários e selo de situação', async ({ page }) => {
	await entrarComSucesso(page, USUARIOS.admin.login);
	await page.goto('/usuarios');
	await page.getByLabel('Buscar por nome, login ou e-mail').fill('Pedro');
	await expect(page).toHaveURL(/busca=Pedro/);
	await expect(page.getByRole('row', { name: /Pedro Pendente/ })).toContainText('Aguardando ativação');
	await expect(page.getByRole('row', { name: /Ana Administradora/ })).toHaveCount(0);
});

test('regressão: desativar um usuário derruba a sessão dele na hora', async ({ browser }) => {
	const ctxAlvo = await browser.newContext();
	const alvo = await ctxAlvo.newPage();
	await entrarComSucesso(alvo, USUARIOS.alvo.login);

	const ctxAdmin = await browser.newContext();
	const admin = await ctxAdmin.newPage();
	await entrarComSucesso(admin, USUARIOS.admin.login);
	await admin.goto('/usuarios');
	await admin.getByRole('button', { name: `Desativar ${USUARIOS.alvo.nome}` }).click();
	await admin.getByRole('dialog').getByRole('button', { name: 'Desativar' }).click();
	await expect(admin.getByRole('row', { name: new RegExp(USUARIOS.alvo.nome) })).toContainText('Aguardando ativação');

	await alvo.goto('/perfil');
	await expect(alvo).toHaveURL(/\/login/);

	// Reativa para não afetar outros testes.
	await admin.getByRole('button', { name: `Ativar ${USUARIOS.alvo.nome}` }).click();
	await admin.getByRole('dialog').getByRole('button', { name: 'Ativar' }).click();
	await expect(admin.getByRole('row', { name: new RegExp(USUARIOS.alvo.nome) })).toContainText('Ativo');

	await ctxAlvo.close();
	await ctxAdmin.close();
});
