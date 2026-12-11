import { describe, expect, it } from 'vitest';
import { faixaRegistros, paginasVisiveis, verificaLimite, verificaPagina } from '@/lib/pagination';

describe('paginação', () => {
	it('verificaPagina corrige valores inválidos', () => {
		expect(verificaPagina(0, 0)).toEqual([1, 10]);
		expect(verificaPagina(-3, 25)).toEqual([1, 25]);
	});

	it('verificaLimite volta para a última página existente', () => {
		expect(verificaLimite(5, 10, 42)).toEqual([5, 10]);
		expect(verificaLimite(6, 10, 42)).toEqual([5, 10]);
		expect(verificaLimite(3, 50, 13)).toEqual([1, 50]);
		expect(verificaLimite(2, 10, 0)).toEqual([1, 10]);
	});

	it.each([
		[1, 10, 5, [1]],
		[1, 10, 25, [1, 2, 3]],
		[1, 10, 100, [1, 2, 3]],
		[2, 10, 100, [1, 2, 3]],
		[5, 10, 100, [4, 5, 6]],
		[10, 10, 100, [8, 9, 10]],
		[99, 10, 100, [8, 9, 10]],
	])('paginasVisiveis(%i, %i, %i) = %j', (pagina, limite, total, esperado) => {
		expect(paginasVisiveis(pagina, limite, total)).toEqual(esperado);
	});

	it('faixaRegistros', () => {
		expect(faixaRegistros(1, 10, 42)).toBe('1 a 10 de 42');
		expect(faixaRegistros(5, 10, 42)).toBe('41 a 42 de 42');
		expect(faixaRegistros(1, 10, 0)).toBe('0 de 0');
	});
});
