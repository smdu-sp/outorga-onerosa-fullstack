import { defineConfig, devices } from '@playwright/test';
import { existsSync } from 'node:fs';

if (existsSync('.env')) process.loadEnvFile('.env');

// Porta própria para o e2e não colidir com o `npm run dev` do dia a dia.
const PORTA = Number(process.env.E2E_PORTA ?? 3101);
const BASE_URL = `http://localhost:${PORTA}`;

export default defineConfig({
	testDir: 'tests/e2e',
	globalSetup: './tests/e2e/global-setup.ts',
	fullyParallel: false,
	workers: 1,
	retries: process.env.CI ? 1 : 0,
	timeout: 60_000,
	expect: { timeout: 15_000 },
	reporter: process.env.CI ? 'github' : 'list',
	use: {
		baseURL: BASE_URL,
		trace: 'retain-on-failure',
		locale: 'pt-BR',
	},
	projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
	webServer: {
		command: `npx next dev --turbopack -p ${PORTA}`,
		url: `${BASE_URL}/login`,
		timeout: 180_000,
		reuseExistingServer: false,
		env: {
			// Sempre o banco de TESTE e login sem LDAP (qualquer senha para usuário ativo).
			DATABASE_URL: process.env.DATABASE_URL_TEST ?? '',
			ENVIRONMENT: 'local',
			AUTH_SECRET: process.env.AUTH_SECRET || 'segredo-apenas-para-testes-e2e-0000000000',
			AUTH_URL: BASE_URL,
			AUTH_TRUST_HOST: 'true',
			// Pasta de build separada: roda junto com o `npm run dev` (porta 3001) sem disputar a .next.
			NEXT_DIST_DIR: '.next-e2e',
		},
	},
});
