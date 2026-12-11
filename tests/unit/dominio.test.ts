/**
 * Regras de domínio puras (projeto/contexto-dominio.md): parsing tolerante das
 * planilhas, situação das parcelas, número do processo e arrecadação.
 */
import { describe, expect, it } from 'vitest';
import { limparTexto, paraTextoDecimal, parseNumeroBr } from '@/lib/parse-numero-br';
import { normalizarSituacaoParcela, situacaoEmQuebra, situacaoQuitada } from '@/lib/normalizar-status';
import {
	detectarFormatoNumeroProcesso,
	digitoVerificadorSeiValido,
	formatarNumeroProcesso,
	mascararNumeroProcesso,
	normalizarNumeroProcesso,
	seiComDigitoInvalido,
} from '@/lib/mascara-processo';
import { parcelaArrecadadaNoPeriodo, recalcularStatusPagamento } from '@/lib/parcelas-utils';

const dia = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

describe('parseNumeroBr', () => {
	it.each([
		['R$ 1.234,56', 1234.56],
		['1.234.567,8', 1234567.8],
		['  12,5 ', 12.5],
		['1.000', 1000], // ponto é milhar no formato BR
		[1234.5, 1234.5],
		['R$ 900,00', 900], // NBSP vindo do Excel
	])('%s → %s', (entrada, esperado) => {
		expect(parseNumeroBr(entrada)).toBe(esperado);
	});

	it.each([[''], ['-'], ['nan'], ['NaN'], [null], [undefined], ['abc']])('%s → undefined', (entrada) => {
		expect(parseNumeroBr(entrada)).toBeUndefined();
	});

	it('desembrulha células do exceljs (fórmula e rich text)', () => {
		expect(parseNumeroBr({ result: 42 })).toBe(42);
		expect(parseNumeroBr({ richText: [{ text: '1.5' }, { text: '00,25' }] })).toBe(1500.25);
	});

	it('limparTexto e paraTextoDecimal', () => {
		expect(limparTexto('  a  b ')).toBe('a  b');
		expect(limparTexto('nan')).toBeUndefined();
		expect(paraTextoDecimal('1.234,50')).toBe('1234.5');
		expect(paraTextoDecimal('-')).toBeNull();
	});
});

describe('situação da parcela (preenchimento inconsistente)', () => {
	it.each([
		['Pago', 'QUITADO'],
		['QUITADO', 'QUITADO'],
		['quitado ', 'QUITADO'],
		['À vista', 'QUITADO'],
		['A Vencer', 'A_VENCER'],
		['A VENCER', 'A_VENCER'],
		['vencido', 'A_VENCER'],
		['Quebra', 'QUEBRA'],
		['QUEBRA (pago parcialmente)', 'QUEBRA'], // quebra vence "pago"
		['', 'INDEFINIDO'],
		['[object Object]', 'INDEFINIDO'],
	])('"%s" → %s', (entrada, esperado) => {
		expect(normalizarSituacaoParcela(entrada)).toBe(esperado);
	});

	it('data ou objeto vazados na coluna não viram status', () => {
		expect(normalizarSituacaoParcela(new Date())).toBe('INDEFINIDO');
		expect(normalizarSituacaoParcela({ foo: 1 })).toBe('INDEFINIDO');
	});

	it('quitada / em quebra', () => {
		expect(situacaoQuitada('Pago')).toBe(true);
		expect(situacaoQuitada('Quebra')).toBe(false);
		expect(situacaoQuitada('???')).toBeUndefined();
		expect(situacaoEmQuebra('quebra')).toBe(true);
	});
});

describe('número do processo', () => {
	it('persistido só com dígitos; exibido com a máscara certa', () => {
		expect(normalizarNumeroProcesso('1010.2019/0001812-5')).toBe('1010201900018125');
		expect(mascararNumeroProcesso('1010201900018125')).toBe('1010.2019/0001812-5');
		expect(mascararNumeroProcesso('201801255489')).toBe('2018-0.125.548-9');
		expect(mascararNumeroProcesso('texto livre')).toBe('texto livre');
	});

	it('formata enquanto digita', () => {
		expect(formatarNumeroProcesso('10102019', 'SEI')).toBe('1010.2019');
		expect(formatarNumeroProcesso('2018012', 'FISICO')).toBe('2018-0.12');
	});

	it('detecta o formato', () => {
		expect(detectarFormatoNumeroProcesso('1010.2019/0001812-5')).toBe('SEI');
		expect(detectarFormatoNumeroProcesso('2018-0.125.548-9')).toBe('FISICO');
		expect(detectarFormatoNumeroProcesso('123')).toBeNull();
	});

	it('dígito verificador do SEI (módulo 11)', () => {
		// Gera um número válido a partir de 15 dígitos e confere que mudar o DV o invalida.
		const base = '101020190001812';
		const valido = [...'0123456789'].map((d) => base + d).filter(digitoVerificadorSeiValido);
		expect(valido).toHaveLength(1);
		const errado = base + String((Number(valido[0].at(-1)) + 1) % 10);
		expect(seiComDigitoInvalido(valido[0])).toBe(false);
		expect(seiComDigitoInvalido(errado)).toBe(true);
		expect(seiComDigitoInvalido('201801255489')).toBe(false); // físico não é verificável
	});
});

describe('arrecadação (regras de ouro 2 e 3)', () => {
	it('arrecadado = quitada; quebra NÃO conta', () => {
		const paga = { status_quitacao: true, data_quitacao: dia('2024-03-10') };
		expect(parcelaArrecadadaNoPeriodo(paga, { ano: 2024 })).toBe(true);
		expect(parcelaArrecadadaNoPeriodo({ ...paga, quebra: true }, { ano: 2024 })).toBe(false);
		expect(parcelaArrecadadaNoPeriodo({ status_quitacao: false, vencimento: dia('2024-03-10') }, { ano: 2024 })).toBe(false);
	});

	it('período pelo pagamento (mês 0-11 e intervalo livre)', () => {
		const p = { status_quitacao: true, data_quitacao: dia('2024-03-10'), vencimento: dia('2024-01-10') };
		expect(parcelaArrecadadaNoPeriodo(p, { ano: 2024, mes: 2 })).toBe(true);
		expect(parcelaArrecadadaNoPeriodo(p, { ano: 2024, mes: 0 })).toBe(false);
		expect(parcelaArrecadadaNoPeriodo(p, { dataInicio: dia('2024-03-10'), dataFim: dia('2024-03-10') })).toBe(true);
		expect(parcelaArrecadadaNoPeriodo(p, { dataInicio: dia('2024-03-11') })).toBe(false);
	});

	it('quitada sem data usa o vencimento passado; pagamento no futuro não conta', () => {
		expect(parcelaArrecadadaNoPeriodo({ status_quitacao: true, vencimento: dia('2023-05-01') }, { ano: 2023 })).toBe(true);
		expect(parcelaArrecadadaNoPeriodo({ status_quitacao: true, data_quitacao: dia('2999-01-01') })).toBe(true); // sem filtro
		expect(parcelaArrecadadaNoPeriodo({ status_quitacao: true, data_quitacao: dia('2999-01-01') }, { ano: 2999 })).toBe(false);
	});

	it('status do processo: quebra > quitado > em pagamento', () => {
		expect(recalcularStatusPagamento([{ status_quitacao: true }, { quebra: true }])).toBe('QUEBRA');
		expect(recalcularStatusPagamento([{ status_quitacao: true }, { status_quitacao: true }])).toBe('QUITADO');
		expect(recalcularStatusPagamento([{ status_quitacao: true }, { status_quitacao: false }])).toBe('EM_PAGAMENTO');
		expect(recalcularStatusPagamento([])).toBe('EM_PAGAMENTO');
	});
});
