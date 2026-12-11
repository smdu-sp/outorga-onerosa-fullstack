import react from '@vitejs/plugin-react';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

// Carrega o .env inteiro (não só VITE_*) para os testes de integração acharem DATABASE_URL_TEST.
const env = loadEnv('test', process.cwd(), '');

export default defineConfig({
	plugins: [react()],
	resolve: { tsconfigPaths: true },
	test: {
		projects: [
			{
				extends: true,
				test: {
					name: 'unit',
					environment: 'jsdom',
					include: ['tests/unit/**/*.test.{ts,tsx}'],
				},
			},
			{
				extends: true,
				test: {
					name: 'integracao',
					environment: 'node',
					include: ['tests/integracao/**/*.test.ts'],
					// Banco de teste tem as tabelas ESVAZIADAS a cada teste (só aceita nome terminado em _test).
					env: { ...env, DATABASE_URL: env.DATABASE_URL_TEST ?? '' },
					globalSetup: ['tests/integracao/global-setup.ts'],
					setupFiles: ['tests/integracao/setup.ts'],
					// next-auth importa 'next/server' sem extensão; processado pelo Vite, resolve normalmente.
					server: { deps: { inline: ['next-auth', '@auth/core'] } },
					fileParallelism: false,
					testTimeout: 20_000,
					hookTimeout: 60_000,
				},
			},
		],
	},
});
