/* eslint-disable @typescript-eslint/no-explicit-any -- leitura de GeoJSON e SQL cru */
/**
 * Popula um banco de DEMONSTRAÇÃO com dados 100% fictícios (processos, parcelas,
 * monitoramento DEUSO, Cota de Solidariedade, multas, SQLs, licenciamento e
 * planejamento orçamentário).
 *
 * Trava de segurança: só roda se o nome do banco em DATABASE_URL contiver "demo".
 * Determinístico: a mesma SEMENTE gera sempre os mesmos dados.
 *
 * Uso:
 *   DATABASE_URL=mysql://.../outorga_demo npx tsx prisma/seed-demo.ts
 *
 * Pré-requisitos no banco demo: schema aplicado (prisma db push), usuários/permissões
 * e cadastros de licenciamento (prisma/seed-licenciamento.ts).
 */

import { PrismaClient, Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { digitoVerificadorSeiValido } from '../lib/mascara-processo';
import { classificarAntecipacao } from '../lib/antecipacao';
import { recalcularStatusPagamento } from '../lib/parcelas-utils';

const prisma = new PrismaClient();

const QTD_PROCESSOS = 850;
const QTD_LICENCIAMENTO = 220;
const SEMENTE = 20261203;
const HOJE = new Date(Date.UTC(2026, 11, 3));

// ---------------------------------------------------------------- aleatoriedade

let estado = SEMENTE >>> 0;
function rnd(): number {
	// mulberry32
	estado = (estado + 0x6d2b79f5) >>> 0;
	let t = estado;
	t = Math.imul(t ^ (t >>> 15), t | 1);
	t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
	return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
const pick = <T>(arr: readonly T[]): T => arr[Math.floor(rnd() * arr.length)];
const chance = (p: number) => rnd() < p;
function pesado<T>(opcoes: readonly (readonly [T, number])[]): T {
	const total = opcoes.reduce((s, [, w]) => s + w, 0);
	let r = rnd() * total;
	for (const [v, w] of opcoes) {
		r -= w;
		if (r <= 0) return v;
	}
	return opcoes[opcoes.length - 1][0];
}
function normal(): number {
	const u = Math.max(rnd(), 1e-9);
	return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd());
}
const r2 = (n: number) => Math.round(n * 100) / 100;
const pad = (n: number, w: number) => String(n).padStart(w, '0');

// ---------------------------------------------------------------- datas

const MS_DIA = 86_400_000;
const utc = (a: number, m: number, d: number) => new Date(Date.UTC(a, m, d));
const addDias = (d: Date, n: number) => new Date(d.getTime() + n * MS_DIA);
function addMeses(d: Date, n: number): Date {
	const alvo = utc(d.getUTCFullYear(), d.getUTCMonth() + n, 1);
	const ultimo = utc(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0).getUTCDate();
	return utc(alvo.getUTCFullYear(), alvo.getUTCMonth(), Math.min(d.getUTCDate(), ultimo));
}
const minData = (a: Date, b: Date) => (a < b ? a : b);

// ---------------------------------------------------------------- geografia (GeoJSON oficial)

type Distrito = { nome: string; subprefeitura: string; e: number; n: number };

function carregarDistritos(): Distrito[] {
	const dir = path.join(__dirname, '..', 'public', 'camadas');
	const subs = JSON.parse(fs.readFileSync(path.join(dir, 'geoportal_subprefeitura_v2.geojson'), 'utf8'));
	const nomeSub = new Map<number, string>();
	for (const f of subs.features) nomeSub.set(f.properties.cd_identificador_subprefeitura, f.properties.nm_subprefeitura);

	const dist = JSON.parse(fs.readFileSync(path.join(dir, 'geoportal_distrito_municipal_v2.geojson'), 'utf8'));
	return dist.features.map((f: any) => {
		const pontos: number[][] = [];
		const coletar = (c: any) => (typeof c[0] === 'number' ? pontos.push(c) : c.forEach(coletar));
		coletar(f.geometry.coordinates);
		const e = pontos.reduce((s, p) => s + p[0], 0) / pontos.length;
		const n = pontos.reduce((s, p) => s + p[1], 0) / pontos.length;
		return {
			nome: f.properties.nm_distrito_municipal as string,
			subprefeitura: nomeSub.get(f.properties.cd_identificador_subprefeitura) ?? 'SE',
			e,
			n,
		};
	});
}

/** Distritos com mais mercado imobiliário pesam mais — deixa os mapas realistas. */
const DISTRITOS_QUENTES: Record<string, number> = {
	MOEMA: 9, 'ITAIM BIBI': 8, PINHEIROS: 8, 'VILA MARIANA': 8, 'JARDIM PAULISTA': 6, PERDIZES: 6,
	SANTANA: 5, TATUAPE: 6, 'TATUAPÉ': 6, 'SANTO AMARO': 5, 'CAMPO BELO': 5, MOOCA: 5, BUTANTA: 4,
	'BUTANTÃ': 4, 'VILA ANDRADE': 5, 'BARRA FUNDA': 4, LAPA: 4, 'BELA VISTA': 4, 'CONSOLAÇÃO': 4,
	'SAÚDE': 5, IPIRANGA: 4, 'VILA LEOPOLDINA': 4, 'CAMPO GRANDE': 3, 'BELÉM': 3, PENHA: 3,
	'VILA PRUDENTE': 3, 'FREGUESIA DO Ó': 3, 'ALTO DE PINHEIROS': 3, 'REPÚBLICA': 3, 'CAMBUCI': 3,
	'LIBERDADE': 3, 'VILA SÔNIA': 3, MORUMBI: 2, 'JABAQUARA': 3, 'CURSINO': 2, 'VILA FORMOSA': 2,
	'CARRÃO': 2, 'TUCURUVI': 2, 'CASA VERDE': 2, 'PIRITUBA': 2, 'BRÁS': 2, 'SANTA CECÍLIA': 3,
};

// ---------------------------------------------------------------- identificadores fictícios

function numeroSei(ano: number, orgao: string): string {
	const base = `${orgao}${ano}${pad(int(1, 9_999_999), 7)}`;
	for (let dv = 0; dv <= 9; dv++) if (digitoVerificadorSeiValido(base + dv)) return base + dv;
	return base + '0';
}
const numeroFisico = (ano: number) => `${ano}0${pad(int(1, 999_999), 6)}${int(0, 9)}`;

function cnpjFicticio(): string {
	const n = Array.from({ length: 8 }, () => int(0, 9)).concat([0, 0, 0, 1]);
	const dv = (nums: number[]) => {
		const pesos = nums.length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
		const s = nums.reduce((acc, v, i) => acc + v * pesos[i], 0) % 11;
		return s < 2 ? 0 : 11 - s;
	};
	n.push(dv(n));
	n.push(dv(n));
	const d = n.join('');
	return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}

const PREFIXOS = ['Incorporadora', 'Construtora', 'Empreendimentos Imobiliários', 'Residencial', 'Desenvolvimento Urbano', 'Edificações'];
const NOMES = [
	'Horizonte Azul', 'Ipê Dourado', 'Vista Serena', 'Bosque Alto', 'Aurora Paulistana', 'Solar dos Ventos',
	'Pedra Clara', 'Cerejeira', 'Mirante Sul', 'Terra Firme', 'Nova Aliança', 'Quinta das Flores',
	'Monte Sereno', 'Lago Verde', 'Brisa Leste', 'Jatobá', 'Sabiá', 'Araucária', 'Paineira', 'Manacá',
	'Primavera Urbana', 'Alameda Viva', 'Praça Nova', 'Raízes', 'Atrium', 'Vértice', 'Prisma', 'Ônix',
	'Topázio', 'Âmbar', 'Coral', 'Íris', 'Nascente', 'Planalto Verde', 'Vale do Sol', 'Rosa dos Ventos',
];
const SUFIXOS = ['Ltda', 'S.A.', 'SPE Ltda', 'Participações Ltda', 'Eireli'];

function interessadoFicticio(): string {
	const base = `${pick(PREFIXOS)} ${pick(NOMES)}`;
	return chance(0.45) ? `${base} SPE ${int(1, 60)} Ltda` : `${base} ${pick(SUFIXOS)}`;
}

const LOGRADOUROS: [string, string][] = [
	['R', 'DAS PALMEIRAS'], ['R', 'DOS IPES'], ['R', 'DAS ACACIAS'], ['AV', 'DAS NACOES'], ['R', 'DO BOSQUE'],
	['R', 'DAS FLORES'], ['R', 'SAO BENTO DO NORTE'], ['AV', 'DOS EUCALIPTOS'], ['R', 'DOS JASMINS'],
	['R', 'DAS ORQUIDEAS'], ['R', 'DO MIRANTE'], ['AL', 'DOS GIRASSOIS'], ['R', 'DA ALVORADA'],
	['R', 'DAS AROEIRAS'], ['AV', 'DO CONTORNO'], ['R', 'DOS CEDROS'], ['R', 'DAS MAGNOLIAS'],
	['R', 'DO PORTO VELHO'], ['TV', 'DAS HORTENSIAS'], ['R', 'DOS PINHEIRAIS'], ['R', 'DAS AZALEIAS'],
	['AV', 'DAS ARAUCARIAS'], ['R', 'DA ESPERANCA'], ['R', 'DO CAMPO ALEGRE'], ['R', 'DAS VIOLETAS'],
];

// ---------------------------------------------------------------- vocabulário urbanístico

const MACROAREAS: [string, number][] = [
	['URBANIZAÇÃO CONSOLIDADA', 45], ['QUALIFICAÇÃO DA URBANIZAÇÃO', 30], ['ESTRUTURAÇÃO METROPOLITANA', 15],
	['REDUÇÃO DA VULNERABILIDADE URBANA', 7], ['REDUÇÃO DA VULNERABILIDADE URBANA E RECUPERAÇÃO AMBIENTAL', 3],
];
const SUBSETORES: [string, number][] = [
	['NA', 70], ['ARCO TIETÊ', 6], ['ARCO PINHEIROS', 5], ['ARCO LESTE', 5], ['ARCO TAMANDUATEÍ', 5],
	['ARCO JURUBATUBA', 4], ['CENTRO HISTÓRICO', 3], ['NOROESTE', 2],
];
const ZONAS_18081: [string, number][] = [
	['ZEU', 30], ['ZEUP', 10], ['ZM', 18], ['ZC', 14], ['ZEM', 8], ['ZCOR-1', 4], ['ZMa', 4], ['ZEIS-3', 5],
	['ZEIS-2', 3], ['ZOE', 2], ['ZPI-1', 2],
];
const USO_R = ['R2v -1', 'R2v -2', 'R2v -3', 'R2v -4', 'R2h -3', 'HMP', 'E-HMP', 'HIS-1 / HIS-2'];
const USO_NR = ['nR1-2', 'nR1-3', 'nR1-5', 'nR1-6', 'nR1-8', 'nR1-12', 'nR2-1', 'nR3-2'];

type OrigemP = 'APROVA_DIGITAL' | 'SEI' | 'SISACOE' | 'FISICO' | 'PORTAL' | 'SLCE';
const ORIGEM_MON: Record<OrigemP, 'APROVA_DIGITAL' | 'SEI' | 'SISACOE' | 'OUTRO'> = {
	APROVA_DIGITAL: 'APROVA_DIGITAL', SEI: 'SEI', SISACOE: 'SISACOE', FISICO: 'OUTRO', PORTAL: 'OUTRO', SLCE: 'OUTRO',
};

// ---------------------------------------------------------------- parcelas

type Cenario = 'NORMAL' | 'QUEBRA' | 'ANTECIPA' | 'ATRASO';

function gerarParcelas(
	processoId: string,
	obrigacao: 'PDE' | 'COTA' | 'AIU',
	total: number,
	qtd: number,
	inicio: Date,
	cpfCnpj: string,
): Prisma.ParcelaCreateManyInput[] {
	const cenario = pesado<Cenario>([['NORMAL', 70], ['QUEBRA', 13], ['ANTECIPA', 9], ['ATRASO', 8]]);
	const valorBase = r2(total / qtd);
	const vencimentos = Array.from({ length: qtd }, (_, i) => addMeses(inicio, i));
	const vencidas = vencimentos.filter((v) => v <= HOJE).length;

	// Ponto de quebra / antecipação / atraso (índices 0-based)
	const pontoQuebra = cenario === 'QUEBRA' && vencidas >= 2 ? int(1, Math.min(vencidas - 1, qtd - 1)) : -1;
	const pontoAntecipa = cenario === 'ANTECIPA' && vencidas >= 1 && vencidas < qtd ? int(0, vencidas - 1) : -1;
	const dataAntecipa =
		pontoAntecipa >= 0 ? minData(addDias(vencimentos[pontoAntecipa], int(-3, 2)), addDias(HOJE, -2)) : null;
	const atrasadas = cenario === 'ATRASO' ? int(1, 2) : 0;

	return vencimentos.map((venc, i) => {
		const valor = i === qtd - 1 ? r2(total - valorBase * (qtd - 1)) : valorBase;
		let quitada = false;
		let quebra = false;
		let dataQuitacao: Date | null = null;

		if (pontoQuebra >= 0 && i >= pontoQuebra) {
			quebra = true;
		} else if (dataAntecipa && i >= pontoAntecipa) {
			quitada = true;
			dataQuitacao = dataAntecipa;
		} else if (venc <= HOJE && !(atrasadas && i >= vencidas - atrasadas)) {
			quitada = true;
			const desvio = pesado<number>([[int(-6, 0), 70], [int(-12, -7), 10], [int(1, 25), 20]]);
			dataQuitacao = minData(addDias(venc, desvio), HOJE);
			if (chance(0.02)) dataQuitacao = null; // quitada sem data (acontece na planilha)
		}

		const ant = classificarAntecipacao(venc, dataQuitacao);
		return {
			id: randomUUID(),
			processo_id: processoId,
			obrigacao,
			num_parcela: i + 1,
			valor,
			vencimento: venc,
			data_quitacao: dataQuitacao,
			ano_pagamento: quitada ? (dataQuitacao ?? venc).getUTCFullYear() : null,
			cpf_cnpj: cpfCnpj,
			status_quitacao: quitada,
			quebra,
			antecipada: quitada && ant.antecipada,
			dias_antecipacao: quitada && ant.diasAntecipacao > 0 ? ant.diasAntecipacao : null,
		};
	});
}

function valorContrapartida(tipo: 'PDE' | 'COTA' | 'AIU'): number {
	const mediana = tipo === 'COTA' ? 3_800_000 : tipo === 'AIU' ? 2_200_000 : 1_150_000;
	const v = Math.exp(Math.log(mediana) + normal() * 1.0);
	return r2(Math.min(Math.max(v, 45_000), 58_000_000));
}

const qtdParcelas = () =>
	pesado<number>([[10, 58], [5, 14], [1, 11], [3, 5], [2, 3], [4, 2], [6, 2], [12, 2], [20, 2], [8, 1]]);

// ---------------------------------------------------------------- main

async function inserir<T>(nome: string, dados: T[], fn: (lote: T[]) => Promise<unknown>) {
	for (let i = 0; i < dados.length; i += 1000) await fn(dados.slice(i, i + 1000));
	console.log(`  ${nome}: ${dados.length}`);
}

async function main() {
	const [{ db }] = await prisma.$queryRawUnsafe<{ db: string }[]>('SELECT DATABASE() AS db');
	if (!/demo/i.test(db)) {
		throw new Error(`Banco "${db}" não parece ser de demonstração (precisa conter "demo"). Abortado.`);
	}
	if ((await prisma.processo.count()) > 0) {
		if (!process.argv.includes('--recriar')) {
			throw new Error(`Banco "${db}" já tem processos. Use --recriar para apagar os dados demo e gerar de novo.`);
		}
		console.log('Apagando dados demo anteriores...');
		await prisma.processoLicenciamento.deleteMany();
		await prisma.planejamentoOrcamentario.deleteMany();
		await prisma.processo.deleteMany(); // cascata: parcelas, fichas, sqls, multas, cota
	}
	console.log(`=== Seed DEMO (dados fictícios) em "${db}" ===`);

	const usuarios = await prisma.usuario.findMany({ select: { id: true } });
	const criador = usuarios[0]?.id ?? null;
	const distritos = carregarDistritos();
	const pesosDistritos = distritos.map((d) => [d, DISTRITOS_QUENTES[d.nome] ?? 1] as const);

	const processos: Prisma.ProcessoCreateManyInput[] = [];
	const parcelas: Prisma.ParcelaCreateManyInput[] = [];
	const multas: Prisma.MultaCreateManyInput[] = [];
	const sqls: Prisma.SqlCreateManyInput[] = [];
	const sqlEnderecos: Prisma.SqlEnderecoCreateManyInput[] = [];
	const fichas: Prisma.MonitoramentoFichaCreateManyInput[] = [];
	const coords: Prisma.MonitoramentoCoordenadaCreateManyInput[] = [];
	const locs: Prisma.MonitoramentoLocalizacaoLoteCreateManyInput[] = [];
	const endMon: Prisma.MonitoramentoEnderecoCreateManyInput[] = [];
	const enqs: Prisma.MonitoramentoEnquadramentoUrbanisticoCreateManyInput[] = [];
	const subcats: Prisma.MonitoramentoSubcategoriaUsoCreateManyInput[] = [];
	const calculos: Prisma.MonitoramentoCalculoOutorgaCreateManyInput[] = [];
	const situacoes: Prisma.MonitoramentoSituacaoCreateManyInput[] = [];
	const licencas: Prisma.MonitoramentoLicencaCreateManyInput[] = [];
	const anotacoes: Prisma.MonitoramentoAnotacaoDeusoCreateManyInput[] = [];
	const cotas: Prisma.MonitoramentoCotaSolidariedadeCreateManyInput[] = [];

	const numerosUsados = new Set<string>();
	const resumo: { id: string; num: string; interessado: string; cnpj: string; distrito: Distrito; data: Date; endereco: string; setor: string; quadra: string; terreno: number; computavel: number; tipo: string }[] = [];

	for (let k = 0; k < QTD_PROCESSOS; k++) {
		const id = randomUUID();
		const tipo = pesado<'PDE' | 'COTA' | 'AIU'>([['PDE', 78], ['COTA', 15], ['AIU', 7]]);
		const ano = pesado<number>([
			[2015, 3], [2016, 3], [2017, 4], [2018, 5], [2019, 6], [2020, 6], [2021, 8], [2022, 10],
			[2023, 12], [2024, 14], [2025, 15], [2026, 12],
		]);
		const ultimoMes = ano === 2026 ? 10 : 11;
		const dataEntrada = utc(ano, int(0, ultimoMes), int(1, 28));

		let origem: OrigemP;
		if (ano <= 2017) origem = pesado<OrigemP>([['FISICO', 55], ['SEI', 30], ['SISACOE', 15]]);
		else if (ano <= 2020) origem = pesado<OrigemP>([['SEI', 45], ['SISACOE', 20], ['APROVA_DIGITAL', 25], ['FISICO', 10]]);
		else origem = pesado<OrigemP>([['APROVA_DIGITAL', 58], ['SEI', 27], ['PORTAL', 6], ['SLCE', 5], ['SISACOE', 4]]);

		let num: string;
		do {
			num = origem === 'FISICO' ? numeroFisico(ano) : numeroSei(ano, pick(['1010', '1020', '6068', '6066']));
		} while (numerosUsados.has(num));
		numerosUsados.add(num);

		const distrito = pesado(pesosDistritos);
		const interessado = interessadoFicticio();
		const cnpj = cnpjFicticio();
		const setor = pad(int(1, 310), 3);
		const quadra = pad(int(1, 350), 3);
		const lote = pad(int(1, 400), 4);
		const dvSql = int(0, 9);
		const [tl, nl] = pick(LOGRADOUROS);
		const numeroEnd = String(int(10, 3200));
		const codlog = pad(int(1, 99999), 5) + '-' + int(0, 9);
		const coordE = r2(distrito.e + normal() * 600);
		const coordN = r2(distrito.n + normal() * 600);

		processos.push({
			id,
			tipo,
			codigo: tipo === 'PDE' ? '79' : tipo === 'COTA' ? '78' : '109',
			num_processo: num,
			protocolo_ad: origem === 'APROVA_DIGITAL' ? `#${int(10000, 99999)}-${String(ano).slice(2)}` : null,
			data_entrada: dataEntrada,
			data_autuacao: addDias(dataEntrada, -int(5, 120)),
			origem,
			interessado,
			cnpj,
			sql_incra: `${setor}${quadra}${lote}${dvSql}`,
			sql_formatado: `${setor}.${quadra}.${lote}-${dvSql}`,
			criado_por: criador,
			status_pagamento: 'EM_PAGAMENTO', // recalculado abaixo
		});

		// Obrigações: principal + (às vezes) Cota junto com OODC
		const obrigacoes: ('PDE' | 'COTA' | 'AIU')[] = [tipo];
		if (tipo !== 'COTA' && chance(0.08)) obrigacoes.push('COTA');
		const inicio = addMeses(dataEntrada, int(1, 4));
		const minhas: Prisma.ParcelaCreateManyInput[] = [];
		let totalCota = 0;
		for (const ob of obrigacoes) {
			const total = valorContrapartida(ob);
			if (ob === 'COTA') totalCota = total;
			minhas.push(...gerarParcelas(id, ob, total, qtdParcelas(), ob === tipo ? inicio : addMeses(inicio, int(0, 3)), cnpj));
		}
		parcelas.push(...minhas);
		processos[k].status_pagamento = recalcularStatusPagamento(minhas) as 'EM_PAGAMENTO' | 'QUITADO' | 'QUEBRA';
		const totalProc = minhas.reduce((s, p) => s + p.valor, 0);

		// Multa (5%)
		if (chance(0.05)) {
			const paga = chance(0.6);
			multas.push({
				id: randomUUID(),
				processo_id: id,
				valor: r2(totalProc * (0.02 + rnd() * 0.08)),
				status_quitacao: paga,
				data_quitacao: paga ? minData(addMeses(inicio, int(2, 18)), HOJE) : null,
			});
		}

		// SQL + endereço
		const sqlId = randomUUID();
		sqls.push({
			id: sqlId,
			processo_id: id,
			setor,
			quadra,
			lote_cadastrado: `${lote}-${dvSql}`,
			lote_atualizado: `${lote}-${dvSql}`,
			codigo_logradouro: codlog,
			coordenada_e: coordE,
			coordenada_n: coordN,
		});
		sqlEnderecos.push({ id: randomUUID(), sql_id: sqlId, ordem: 1, tipo: tl, titulo: null, nome: nl, numero: numeroEnd });

		// Áreas do empreendimento
		const terreno = r2(Math.exp(Math.log(1800) + normal() * 0.7));
		const caBasico = pesado<number>([[1, 80], [2, 15], [1.5, 5]]);
		const caUtil = r2(caBasico + 0.6 + rnd() * 3);
		const computavel = r2(terreno * caUtil);
		resumo.push({ id, num, interessado, cnpj, distrito, data: dataEntrada, endereco: `${tl} ${nl}, ${numeroEnd}`, setor, quadra, terreno, computavel, tipo });

		// Ficha de monitoramento DEUSO (88%)
		if (chance(0.88)) {
			const fichaId = randomUUID();
			fichas.push({
				id: fichaId,
				processo_id: id,
				responsavel_preenchimento: pick(['DEUSO-01', 'DEUSO-02', 'DEUSO-03', 'DEUSO-04']),
				proposta_oodc_id: String(int(1000, 9999)),
				numero_proposta: `${int(1, 999)}/${ano}`,
				proprietario_interessado: interessado,
			});
			coords.push({ id: randomUUID(), monitoramento_ficha_id: fichaId, coordenada_e: coordE, coordenada_n: coordN });
			locs.push({
				id: randomUUID(), monitoramento_ficha_id: fichaId, setor, quadra,
				lote_cadastrado: `${lote}-${dvSql}`, lote_atualizado: `${lote}-${dvSql}`, codigo_logradouro: codlog,
			});
			endMon.push({ id: randomUUID(), monitoramento_ficha_id: fichaId, ordem: 1, tipo: tl, titulo: null, nome: nl, numero: numeroEnd });

			const tipologia = pesado<string>([['R', 68], ['nR', 14], ['R/nR', 18]]);
			enqs.push({
				id: randomUUID(),
				monitoramento_ficha_id: fichaId,
				distrito: distrito.nome,
				subprefeitura: distrito.subprefeitura,
				macrozona: chance(0.95) ? 'ESTRUTURAÇÃO E QUALIFICAÇÃO URBANA' : 'PROTEÇÃO E RECUPERAÇÃO AMBIENTAL',
				macroarea: pesado(MACROAREAS),
				subsetor: pesado(SUBSETORES),
				intervencao_urbanistica: tipo === 'AIU' ? 'AIUSC' : null,
				intervencao_setor: tipo === 'AIU' ? pick(['Setor Central', 'Perímetro de Adesão']) : null,
				zona_uso_1_18081: pesado(ZONAS_18081),
				zona_uso_2_17975: null,
				zona_uso_3_16402: null,
				zona_uso_4_16050: null,
				zona_uso_5_13885: null,
				zona_uso_6_13885: null,
				tipologia_uso_oodc: tipologia,
			});
			subcats.push({
				id: randomUUID(),
				monitoramento_ficha_id: fichaId,
				uso_r_hmp_his: tipologia === 'nR' ? '-' : pick(USO_R),
				uso_nr: tipologia === 'R' ? '-' : pick(USO_NR),
			});

			const parteR = tipologia === 'R' ? 1 : tipologia === 'nR' ? 0 : 0.7;
			const objeto = r2(Math.max(computavel - terreno * caBasico, 0));
			const fp = r2(0.7 + rnd() * 0.6);
			calculos.push({
				id: randomUUID(),
				monitoramento_ficha_id: fichaId,
				fp_uso_r: parteR > 0 ? fp : null,
				fp_uso_nr: parteR < 1 ? r2(fp + 0.1) : null,
				fs_uso_r: parteR > 0 ? pick([1, 1, 1, 0.8]) : null,
				fs_uso_nr: parteR < 1 ? 1 : null,
				area_objeto_uso_r: r2(objeto * parteR),
				area_objeto_uso_nr: r2(objeto * (1 - parteR)),
				area_total_objeto: objeto,
				area_computavel_total: computavel,
				area_construida_total: r2(computavel * (1.4 + rnd() * 0.6)),
				contrapartida_total: r2(totalProc), // backfill-totais reescreve a partir das parcelas
				coeficiente_basico: caBasico,
				coeficiente_utilizado: caUtil,
				area_terreno: terreno,
				valor_m2_quadro14: r2(1500 + rnd() * 9000),
				percentual_fachada_ativa: chance(0.3) ? r2(rnd() * 50) : null,
				area_fruicao_publica: chance(0.2) ? r2(terreno * 0.1) : null,
				area_doacao_calcada: chance(0.25) ? r2(10 + rnd() * 150) : null,
			});

			const status = processos[k].status_pagamento;
			situacoes.push({
				id: randomUUID(),
				monitoramento_ficha_id: fichaId,
				incidencia_cota_solidariedade: obrigacoes.includes('COTA') ? 'SIM' : 'NAO',
				situacao: status === 'QUITADO' ? 'QUITADO' : chance(0.05) ? 'SEM_INFORMACAO' : 'EM_PAGAMENTO',
				origem: ORIGEM_MON[origem],
			});

			const dtAprov = addDias(dataEntrada, int(20, 200));
			if (dtAprov <= HOJE) {
				licencas.push({
					id: randomUUID(), monitoramento_ficha_id: fichaId, tipo: 'APROVACAO',
					numero: `${dtAprov.getUTCFullYear()}/${pad(int(1, 99999), 5)}-00`, tipo_documento: 'Alvará de Aprovação', data_expedicao: dtAprov,
				});
				const dtExec = addDias(dtAprov, int(60, 500));
				if (dtExec <= HOJE && chance(0.7)) {
					licencas.push({
						id: randomUUID(), monitoramento_ficha_id: fichaId, tipo: 'EXECUCAO',
						numero: `${dtExec.getUTCFullYear()}/${pad(int(1, 99999), 5)}-00`, tipo_documento: 'Alvará de Execução', data_expedicao: dtExec,
					});
					const dtCert = addDias(dtExec, int(500, 1300));
					if (dtCert <= HOJE && chance(0.8)) {
						licencas.push({
							id: randomUUID(), monitoramento_ficha_id: fichaId, tipo: 'CERTIFICADO_CONCLUSAO',
							numero: `${dtCert.getUTCFullYear()}/${pad(int(1, 99999), 5)}-00`, tipo_documento: 'Certificado de Conclusão', data_expedicao: dtCert,
						});
					}
				}
			}
			anotacoes.push({
				id: randomUUID(),
				monitoramento_ficha_id: fichaId,
				observacao_historico: chance(0.3) ? pick([
					'Parcelamento deferido conforme Decreto vigente.',
					'Interessado solicitou antecipação do saldo.',
					'Aguardando confirmação de pagamento junto à PRODAM.',
					'Processo modificativo em análise.',
					'Ficha revisada pela equipe DEUSO.',
				]) : null,
				data_informacao_dmus: chance(0.5) ? addDias(dataEntrada, int(30, 400)) : null,
				preenchimento_qgis: chance(0.6) ? 'OK' : null,
			});
		}

		// Ficha da Cota de Solidariedade
		if (obrigacoes.includes('COTA')) {
			const pago = minhas.filter((p) => p.obrigacao === 'COTA' && p.status_quitacao).reduce((s, p) => s + p.valor, 0);
			cotas.push({
				id: randomUUID(),
				processo_id: id,
				proposta_oodc: int(1000, 9999),
				setor, quadra, lote: `${lote}-${dvSql}`, codigo_logradouro: codlog,
				endereco: `${tl} ${nl}, ${numeroEnd}`,
				proprietario_interessado: interessado,
				distrito: distrito.nome,
				subprefeitura: distrito.subprefeitura,
				macrozona: 'ESTRUTURAÇÃO E QUALIFICAÇÃO URBANA',
				macroarea: pesado(MACROAREAS),
				zona_uso: pesado(ZONAS_18081),
				coeficiente_utilizado: caUtil,
				area_terreno: terreno,
				valor_m2_quadro14: r2(1500 + rnd() * 9000),
				origem: ORIGEM_MON[origem],
				area_habitacao_social: '-',
				situacao_cota: pago >= totalCota - 1 ? 'Quitado' : 'Em pagamento',
				modalidade: pesado<string>([['Depósito FUNDURB', 80], ['Produção de HIS', 14], ['Doação de terreno', 6]]),
				estimativa_deposito_fundurb: r2(totalCota * (0.95 + rnd() * 0.1)),
				valor_calculado_processo: totalCota,
				valor_pago: r2(pago),
				valor_devido: r2(Math.max(totalCota - pago, 0)),
				planilha_calculo_cota: 'CONSTA',
				termo_compromisso_portaria: chance(0.8) ? 'CONSTA' : 'NAO_CONSTA',
				area_construida_computavel_total: Math.max(computavel, 20000 + rnd() * 30000),
			});
		}
	}

	console.log('Inserindo processos e dependências...');
	await inserir('processos', processos, (l) => prisma.processo.createMany({ data: l }));
	await inserir('parcelas', parcelas, (l) => prisma.parcela.createMany({ data: l }));
	await inserir('multas', multas, (l) => prisma.multa.createMany({ data: l }));
	await inserir('sqls', sqls, (l) => prisma.sql.createMany({ data: l }));
	await inserir('sql_enderecos', sqlEnderecos, (l) => prisma.sqlEndereco.createMany({ data: l }));
	await inserir('monitoramento_fichas', fichas, (l) => prisma.monitoramentoFicha.createMany({ data: l }));
	await inserir('coordenadas', coords, (l) => prisma.monitoramentoCoordenada.createMany({ data: l }));
	await inserir('localizacao_lote', locs, (l) => prisma.monitoramentoLocalizacaoLote.createMany({ data: l }));
	await inserir('enderecos_monitoramento', endMon, (l) => prisma.monitoramentoEndereco.createMany({ data: l }));
	await inserir('enquadramento', enqs, (l) => prisma.monitoramentoEnquadramentoUrbanistico.createMany({ data: l }));
	await inserir('subcategorias_uso', subcats, (l) => prisma.monitoramentoSubcategoriaUso.createMany({ data: l }));
	await inserir('calculo_outorga', calculos, (l) => prisma.monitoramentoCalculoOutorga.createMany({ data: l }));
	await inserir('situacao', situacoes, (l) => prisma.monitoramentoSituacao.createMany({ data: l }));
	await inserir('licencas', licencas, (l) => prisma.monitoramentoLicenca.createMany({ data: l }));
	await inserir('anotacoes_deuso', anotacoes, (l) => prisma.monitoramentoAnotacaoDeuso.createMany({ data: l }));
	await inserir('cota_solidariedade', cotas, (l) => prisma.monitoramentoCotaSolidariedade.createMany({ data: l }));

	// Total materializado = soma das parcelas (regra de ouro #1)
	await prisma.$executeRawUnsafe(
		'UPDATE processos p SET p.valor_total_parcelas = (SELECT SUM(pa.valor) FROM parcelas pa WHERE pa.processo_id = p.id)',
	);
	await prisma.$executeRawUnsafe(`
		UPDATE monitoramento_calculo_outorga co
		JOIN monitoramento_fichas f ON f.id = co.monitoramento_ficha_id
		JOIN (SELECT processo_id, SUM(valor) soma FROM parcelas GROUP BY processo_id) t ON t.processo_id = f.processo_id
		SET co.contrapartida_total = t.soma`);

	await seedLicenciamento(resumo, usuarios.map((u) => u.id));
	await seedPlanejamento(criador);

	const [{ arrecadado, contratado }] = await prisma.$queryRawUnsafe<any[]>(
		`SELECT ROUND(SUM(CASE WHEN status_quitacao THEN valor ELSE 0 END)) arrecadado, ROUND(SUM(valor)) contratado FROM parcelas`,
	);
	const porStatus = await prisma.processo.groupBy({ by: ['status_pagamento'], _count: true });
	console.log('\n=== Resumo ===');
	console.log({ arrecadado: Number(arrecadado), contratado: Number(contratado) });
	console.log(porStatus.map((s) => `${s.status_pagamento}: ${s._count}`).join(' | '));
}

// ---------------------------------------------------------------- licenciamento

async function seedLicenciamento(
	processosOutorga: { id: string; interessado: string; cnpj: string; distrito: Distrito; data: Date; endereco: string; setor: string; quadra: string; terreno: number; computavel: number }[],
	usuarios: string[],
) {
	const [situacoesLic, assuntos, divisoes, tiposEvento, categorias] = await Promise.all([
		prisma.situacaoLicenciamento.findMany(),
		prisma.assuntoLicenciamento.findMany(),
		prisma.divisaoLicenciamento.findMany(),
		prisma.tipoEventoLicenciamento.findMany({ where: { categoria: 'TECNICO' } }),
		prisma.categoriaLicenciamento.findMany(),
	]);

	const usados = new Set<string>();
	const lic: Prisma.ProcessoLicenciamentoCreateManyInput[] = [];
	const imoveis: Prisma.ProcessoLicenciamentoImovelCreateManyInput[] = [];
	const interessados: Prisma.ProcessoLicenciamentoInteressadoCreateManyInput[] = [];
	const eventos: Prisma.EventoLicenciamentoCreateManyInput[] = [];
	const dists: Prisma.DistribuicaoLicenciamentoCreateManyInput[] = [];
	const cats: Prisma.ProcessoLicenciamentoCategoriaCreateManyInput[] = [];
	const vinculaveis = [...processosOutorga].sort(() => rnd() - 0.5);

	for (let i = 0; i < QTD_LICENCIAMENTO; i++) {
		const id = randomUUID();
		const coord = pesado<'RESID' | 'SERVIN' | 'COMIN' | 'CAEPP' | 'PARHIS'>([
			['RESID', 40], ['SERVIN', 22], ['COMIN', 15], ['CAEPP', 13], ['PARHIS', 10],
		]);
		const vinculo = i < 140 ? vinculaveis[i] : null; // ~64% ligados a um processo de outorga
		const dataAut = vinculo ? addDias(vinculo.data, -int(30, 200)) : utc(int(2021, 2026), int(0, 10), int(1, 28));
		let num: string;
		do num = numeroSei(dataAut.getUTCFullYear(), '6068'); while (usados.has(num));
		usados.add(num);

		const sit = pesado(situacoesLic.map((s) => [s, s.encerra ? 1 : 3] as const));
		const tecnico = usuarios.length ? pick(usuarios) : null;
		const terreno = vinculo?.terreno ?? r2(400 + rnd() * 6000);
		const divisoesCoord = divisoes.filter((d) => d.coordenadoria === coord);
		const assuntosCoord = assuntos.filter((a) => !a.coordenadoria || a.coordenadoria === coord);

		lic.push({
			id,
			coordenadoria: coord,
			status_ciclo: sit?.encerra ? 'ENCERRADO' : 'ATIVO',
			tipo_sistema: pesado<'SEI' | 'AD' | 'FISICO'>([['AD', 55], ['SEI', 40], ['FISICO', 5]]),
			num_processo: num,
			prioritario: chance(0.1),
			equipamento_publico: coord === 'SERVIN' && chance(0.5),
			data_autuacao: dataAut,
			data_envio_coordenadoria: addDias(dataAut, int(3, 30)),
			data_ult_dist_diretoria: addDias(dataAut, int(30, 60)),
			data_ult_dist_tecnico: addDias(dataAut, int(60, 90)),
			area_terreno_m2: terreno,
			area_construcao_inicial_m2: 0,
			area_construcao_final_m2: vinculo?.computavel ? r2(vinculo.computavel * 1.6) : r2(terreno * (1 + rnd() * 4)),
			zona: pesado(ZONAS_18081),
			categoria_uso: coord === 'RESID' || coord === 'PARHIS' ? 'R' : pick(['nR', 'R/nR']),
			subprefeitura: vinculo?.distrito.subprefeitura ?? pick(processosOutorga).distrito.subprefeitura,
			base_legal_pde: 'Lei 16.050/2014',
			base_legal_lpuos: pick(['Lei 16.402/2016', 'Lei 18.081/2024']),
			base_legal_coe: 'Lei 16.642/2017',
			divisao_id: divisoesCoord.length ? pick(divisoesCoord).id : null,
			assunto_id: assuntosCoord.length ? pick(assuntosCoord).id : null,
			situacao_id: sit?.id ?? null,
			tecnico_atual_id: tecnico,
			processo_outorga_id: vinculo?.id ?? null,
		});
		imoveis.push({
			id: randomUUID(), processo_id: id, tipo: 'PRINCIPAL',
			identificador: vinculo ? `${vinculo.setor}.${vinculo.quadra}` : `${pad(int(1, 310), 3)}.${pad(int(1, 350), 3)}`,
			logradouro: vinculo?.endereco ?? `${pick(LOGRADOUROS).join(' ')}, ${int(10, 3000)}`,
			cep: `0${int(1000, 8499)}-${pad(int(0, 999), 3)}`,
		});
		interessados.push({
			id: randomUUID(), processo_id: id,
			nome: vinculo?.interessado ?? interessadoFicticio(),
			cpf_cnpj: vinculo?.cnpj ?? cnpjFicticio(),
		});
		dists.push({ id: randomUUID(), processo_id: id, tipo: 'DIRETORIA', destino: divisoesCoord[0]?.codigo ?? coord, data_inicio: addDias(dataAut, 30) });
		dists.push({ id: randomUUID(), processo_id: id, tipo: 'TECNICO', tecnico_id: tecnico, data_inicio: addDias(dataAut, 60) });

		let d = addDias(dataAut, int(60, 90));
		const qtdEventos = int(2, 7);
		for (let e = 0; e < qtdEventos && d < HOJE && tiposEvento.length; e++) {
			const fim = addDias(d, int(5, 60));
			eventos.push({
				id: randomUUID(), processo_id: id, categoria: 'TECNICO', tipo_evento_id: pick(tiposEvento).id, tecnico_id: tecnico,
				data_inicio: d, data_termino: fim < HOJE && e < qtdEventos - 1 ? fim : null,
			});
			d = addDias(fim, int(1, 15));
		}
		const catsCoord = categorias.filter((c) => c.coordenadoria === coord);
		if (catsCoord.length && chance(0.4)) cats.push({ id: randomUUID(), processo_id: id, categoria_id: pick(catsCoord).id });
	}

	console.log('Inserindo licenciamento...');
	await inserir('lic_processos', lic, (l) => prisma.processoLicenciamento.createMany({ data: l }));
	await inserir('lic_imoveis', imoveis, (l) => prisma.processoLicenciamentoImovel.createMany({ data: l }));
	await inserir('lic_interessados', interessados, (l) => prisma.processoLicenciamentoInteressado.createMany({ data: l }));
	await inserir('lic_distribuicoes', dists, (l) => prisma.distribuicaoLicenciamento.createMany({ data: l }));
	await inserir('lic_eventos', eventos, (l) => prisma.eventoLicenciamento.createMany({ data: l }));
	await inserir('lic_categorias', cats, (l) => prisma.processoLicenciamentoCategoria.createMany({ data: l }));
}

// ---------------------------------------------------------------- planejamento orçamentário

async function seedPlanejamento(criador: string | null) {
	const { sugerirPlanejamento } = await import('../lib/server/planejamento-orcamentario');
	if (!(await prisma.configuracaoPlanejamento.count())) {
		await prisma.configuracaoPlanejamento.create({ data: { dia_limite: 31, mes_limite: 12 } });
	}
	for (const ano of [2025, 2026]) {
		const parametros = [{ nome: 'IPCA', percentual: 4.5 }, { nome: 'Crescimento do mercado', percentual: 3 }];
		const s = await sugerirPlanejamento(ano, parametros, { distribuicao: 'MEDIA_HISTORICA' });
		await prisma.planejamentoOrcamentario.create({
			data: {
				ano,
				media_base_3_anos: s.media_base_3_anos,
				valor_anual: s.valor_anual,
				metodo_distribuicao: s.metodo_distribuicao,
				criado_por: criador,
				parametros: { create: s.parametros.map((p) => ({ nome: p.nome, percentual: p.percentual, ordem: p.ordem })) },
				meses: { create: s.meses.map((m) => ({ mes: m.mes, valor: m.valor })) },
				historicoAno: { create: s.historico.map((h) => ({ ano: h.ano, valor_real: h.total })) },
			},
		});
		console.log(`  planejamento ${ano}: R$ ${s.valor_anual.toLocaleString('pt-BR')}`);
	}
}

main()
	.then(() => prisma.$disconnect())
	.catch(async (e) => {
		console.error(e);
		await prisma.$disconnect();
		process.exit(1);
	});
