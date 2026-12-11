import type { NextConfig } from "next";

const nextConfig: NextConfig = {
	// O e2e (playwright.config.ts) sobe um `next dev` próprio com NEXT_DIST_DIR=.next-e2e,
	// para não disputar a pasta .next com o `npm run dev` do dia a dia.
	distDir: process.env.NEXT_DIST_DIR || '.next',
	experimental: {
		agentUpgrade: "security",
		serverActions: {
			bodySizeLimit: '10mb',
		},
	},
	allowedDevOrigins: [
		'10.20.4.6',
		'127.0.0.1'
	],
};

export default nextConfig;
