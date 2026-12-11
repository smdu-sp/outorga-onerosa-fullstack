import { describe, expect, it } from 'vitest';
import { filtrarMenu } from '@/lib/menu';
import { lerParametrosLista } from '@/lib/parametros-lista';

const MENU = [
	{ titulo: 'Página Inicial', url: '/' },
	{ titulo: 'Usuários', url: '/usuarios', permissao: 'usuario_buscar_tudo' },
	{ titulo: 'Dados faltantes', url: '/admin/dados-faltantes', permissao: 'processos_ver_todos' },
	{
		titulo: 'Relatórios',
		subItens: [
			{ titulo: 'Geral', url: '/relatorios' },
			{ titulo: 'Planejamento', url: '/relatorios/planejamento-orcamentario', permissao: 'planejamento_orcamentario_editar' },
		],
	},
	{ titulo: 'Só admin', subItens: [{ titulo: 'X', url: '/x', permissao: 'usuario_criar' }] },
];

describe('filtrarMenu', () => {
	it('regressão: quem não tem a permissão não vê os itens de administração', () => {
		expect(filtrarMenu(MENU, [], false).map((i) => i.titulo)).toEqual(['Página Inicial', 'Relatórios']);
	});

	it('mostra o item quando o usuário tem a permissão', () => {
		expect(filtrarMenu(MENU, ['processos_ver_todos'], false).map((i) => i.titulo)).toContain('Dados faltantes');
	});

	it('filtra subitens e some com o grupo que ficou vazio', () => {
		const [, relatorios] = filtrarMenu(MENU, [], false);
		expect(relatorios.subItens?.map((s) => s.titulo)).toEqual(['Geral']);
	});

	it('dev vê tudo', () => {
		expect(filtrarMenu(MENU, [], true)).toBe(MENU);
	});
});

describe('lerParametrosLista', () => {
	it('lê e saneia pagina/limite/busca', () => {
		expect(lerParametrosLista({ pagina: '3', limite: '50', busca: '  maria ' })).toEqual({ pagina: 3, limite: 50, busca: 'maria' });
		expect(lerParametrosLista({ pagina: 'abc', limite: '-1' })).toEqual({ pagina: 1, limite: 10, busca: '' });
		expect(lerParametrosLista({ pagina: ['2', '9'], limite: '99999' })).toEqual({ pagina: 2, limite: 1000, busca: '' });
	});
});
