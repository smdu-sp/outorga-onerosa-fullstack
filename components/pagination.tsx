'use client';

import {
	Pagination as ShadPagination,
	PaginationContent,
	PaginationItem,
	PaginationLink,
} from '@/components/ui/pagination';
import { faixaRegistros, paginasVisiveis } from '@/lib/pagination';
import { ChevronLeftIcon, ChevronRightIcon, ChevronsLeftIcon, ChevronsRightIcon } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import type { MouseEvent } from 'react';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from './ui/select';

const LIMITES = [5, 10, 15, 20, 50];

/**
 * Paginação controlada pela URL (`?pagina=&limite=`). Os valores exibidos vêm das
 * props — já corrigidos pelo servidor (verificaLimite) —, então nunca ficam
 * dessincronizados da lista.
 */
export default function Pagination({ total, pagina, limite }: { total: number; pagina: number; limite: number }) {
	const searchParams = useSearchParams();
	const router = useRouter();
	const pathname = usePathname();

	const ultima = Math.max(1, Math.ceil(total / limite));
	const paginas = paginasVisiveis(pagina, limite, total);

	function urlPara(novaPagina: number, novoLimite = limite) {
		const params = new URLSearchParams(searchParams.toString());
		params.set('pagina', String(novaPagina));
		params.set('limite', String(novoLimite));
		return `${pathname}?${params.toString()}`;
	}

	function irPara(novaPagina: number, novoLimite = limite) {
		router.push(urlPara(novaPagina, novoLimite), { scroll: false });
	}

	/** href real (acessível por teclado / abrir em nova aba) + navegação client-side. */
	function link(novaPagina: number) {
		return {
			href: urlPara(novaPagina),
			onClick: (e: MouseEvent) => {
				e.preventDefault();
				irPara(novaPagina);
			},
		};
	}

	return (
		<ShadPagination>
			<div className='hidden w-[120px] text-xs md:block'>{faixaRegistros(pagina, limite, total)}</div>
			<PaginationContent>
				{!paginas.includes(1) && (
					<PaginationItem>
						<PaginationLink aria-label='Primeira página' {...link(1)}>
							<ChevronsLeftIcon />
						</PaginationLink>
					</PaginationItem>
				)}
				{pagina > 1 && (
					<PaginationItem>
						<PaginationLink aria-label='Página anterior' {...link(pagina - 1)}>
							<ChevronLeftIcon />
						</PaginationLink>
					</PaginationItem>
				)}
				{paginas.map((p) => (
					<PaginationItem key={p}>
						<PaginationLink {...link(p)} isActive={p === pagina}>
							{p}
						</PaginationLink>
					</PaginationItem>
				))}
				{pagina < ultima && (
					<PaginationItem>
						<PaginationLink aria-label='Próxima página' {...link(pagina + 1)}>
							<ChevronRightIcon />
						</PaginationLink>
					</PaginationItem>
				)}
				{!paginas.includes(ultima) && (
					<PaginationItem>
						<PaginationLink aria-label='Última página' {...link(ultima)}>
							<ChevronsRightIcon />
						</PaginationLink>
					</PaginationItem>
				)}
			</PaginationContent>
			{/* Trocar o limite volta para a página 1 — a página atual pode nem existir no novo limite. */}
			<Select value={String(limite)} onValueChange={(v) => irPara(1, Number(v))}>
				<SelectTrigger className='w-[120px]' aria-label='Registros por página'>
					<SelectValue placeholder='Registros' />
				</SelectTrigger>
				<SelectContent>
					<SelectGroup>
						<SelectLabel>Registros</SelectLabel>
						{LIMITES.map((l) => (
							<SelectItem key={l} value={String(l)}>
								{l}
							</SelectItem>
						))}
						{total > LIMITES[LIMITES.length - 1] && total < 1000 && !LIMITES.includes(limite) && (
							<SelectItem value={String(limite)}>{limite}</SelectItem>
						)}
						{total > LIMITES[LIMITES.length - 1] && total < 1000 && limite !== total && (
							<SelectItem value={String(total)}>Todos</SelectItem>
						)}
					</SelectGroup>
				</SelectContent>
			</Select>
		</ShadPagination>
	);
}
