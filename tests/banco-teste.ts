/**
 * Utilitários compartilhados por integração e e2e para o banco de TESTE.
 * Recusa qualquer URL cujo nome de banco não termine em "_test" — trava contra
 * apagar o banco de desenvolvimento (ou de produção) por engano.
 *
 * Nada aqui derruba o banco: o schema é aplicado com `prisma db push` (que recusa
 * mudanças com perda de dados) e os testes só esvaziam as tabelas do banco _test.
 */
import type { PrismaClient } from '@prisma/client';
import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';

export function urlBancoTeste(): string {
	// globalSetup (Vitest/Playwright) roda fora do ambiente de teste: lê o .env direto.
	if (!process.env.DATABASE_URL_TEST && existsSync('.env')) process.loadEnvFile('.env');
	const url = process.env.DATABASE_URL_TEST;
	if (!url) throw new Error('Defina DATABASE_URL_TEST no .env (ex.: mysql://root:root@localhost:3307/meu_sistema_test).');
	if (!nomeDoBanco(url).endsWith('_test')) {
		throw new Error(`DATABASE_URL_TEST aponta para "${nomeDoBanco(url)}" — o nome do banco de teste precisa terminar em "_test".`);
	}
	return url;
}

function nomeDoBanco(url: string): string {
	return new URL(url).pathname.replace(/^\//, '');
}

/**
 * Cria o banco de teste (se não existir) e aplica o schema atual. Se o schema mudou de
 * um jeito que perderia dados, o push falha com a explicação do Prisma — nesse caso
 * apague o banco _test manualmente e rode de novo.
 */
export function prepararBancoTeste(): void {
	const url = urlBancoTeste();
	try {
		execSync('npx prisma db push --skip-generate', {
			stdio: 'pipe',
			env: { ...process.env, DATABASE_URL: url },
		});
	} catch (e) {
		const err = e as { stdout?: Buffer; stderr?: Buffer };
		throw new Error(`prisma db push falhou no banco de teste:\n${err.stderr?.toString() ?? ''}${err.stdout?.toString() ?? ''}`);
	}
}

/** Esvazia todas as tabelas do banco de teste (inclui modelos novos automaticamente). */
export async function limparTabelas(prisma: PrismaClient): Promise<void> {
	const [{ banco }] = await prisma.$queryRawUnsafe<{ banco: string }[]>('SELECT DATABASE() AS banco');
	if (!banco?.endsWith('_test')) throw new Error(`Recusado: "${banco}" não é um banco de teste (_test).`);
	const tabelas = await prisma.$queryRawUnsafe<{ nome: string }[]>(
		"SELECT TABLE_NAME AS nome FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE' AND TABLE_NAME <> '_prisma_migrations'",
	);
	await prisma.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 0');
	try {
		for (const { nome } of tabelas) await prisma.$executeRawUnsafe(`TRUNCATE TABLE \`${nome}\``);
	} finally {
		await prisma.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 1');
	}
}
