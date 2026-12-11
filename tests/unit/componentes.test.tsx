import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ColumnDef } from '@tanstack/react-table';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DataTable from '@/components/data-table';
import { BuscaLista } from '@/components/busca-lista';

const replace = vi.fn();
vi.mock('next/navigation', () => ({
	useRouter: () => ({ replace, push: vi.fn(), refresh: vi.fn() }),
	usePathname: () => '/usuarios',
	useSearchParams: () => new URLSearchParams('pagina=4&limite=20'),
}));

afterEach(() => {
	cleanup();
	replace.mockReset();
	vi.useRealTimers();
});

describe('DataTable', () => {
	const colunas: ColumnDef<{ nome: string }>[] = [{ accessorKey: 'nome', header: 'Nome' }];

	it('renderiza cabeçalho e linhas', () => {
		render(<DataTable columns={colunas} data={[{ nome: 'Ana' }, { nome: 'Bia' }]} />);
		expect(screen.getByText('Nome')).toBeTruthy();
		expect(screen.getByText('Bia')).toBeTruthy();
	});

	it('mostra mensagem quando vazio', () => {
		render(<DataTable columns={colunas} data={[]} />);
		expect(screen.getByText('Nenhum resultado encontrado.')).toBeTruthy();
	});

	it('chama onRowClick com o registro', () => {
		const clique = vi.fn();
		render(<DataTable columns={colunas} data={[{ nome: 'Ana' }]} onRowClick={clique} />);
		fireEvent.click(screen.getByText('Ana'));
		expect(clique).toHaveBeenCalledWith({ nome: 'Ana' });
	});
});

describe('BuscaLista', () => {
	it('grava ?busca= após o debounce e volta para a página 1', () => {
		vi.useFakeTimers();
		render(<BuscaLista placeholder='Buscar' />);
		fireEvent.change(screen.getByLabelText('Buscar'), { target: { value: 'maria' } });
		expect(replace).not.toHaveBeenCalled();
		act(() => {
			vi.advanceTimersByTime(400);
		});
		expect(replace).toHaveBeenCalledWith('/usuarios?pagina=1&limite=20&busca=maria', { scroll: false });
	});

	it('limpar a busca remove o parâmetro', () => {
		vi.useFakeTimers();
		render(<BuscaLista placeholder='Buscar' />);
		fireEvent.change(screen.getByLabelText('Buscar'), { target: { value: '   ' } });
		act(() => {
			vi.advanceTimersByTime(400);
		});
		expect(replace).toHaveBeenCalledWith('/usuarios?pagina=1&limite=20', { scroll: false });
	});
});
