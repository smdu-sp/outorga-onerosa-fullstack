import { afterAll, beforeEach } from 'vitest';
import { prisma } from '@/lib/prisma';
import { limparTabelas } from '../banco-teste';

// Cada teste começa com as tabelas vazias.
beforeEach(async () => {
	await limparTabelas(prisma);
});

afterAll(async () => {
	await prisma.$disconnect();
});
