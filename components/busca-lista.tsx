'use client';

import { Input } from '@/components/ui/input';
import { Search } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

/**
 * Campo de busca das listagens: grava `?busca=` na URL (com debounce) e volta para
 * a página 1. A página (Server Component) lê `searchParams.busca` e filtra no banco.
 */
export function BuscaLista({ placeholder = 'Buscar...' }: { placeholder?: string }) {
	const router = useRouter();
	const pathname = usePathname();
	const searchParams = useSearchParams();
	const [valor, setValor] = useState(searchParams.get('busca') ?? '');
	const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

	useEffect(() => () => clearTimeout(timer.current), []);

	function aoDigitar(texto: string) {
		setValor(texto);
		clearTimeout(timer.current);
		timer.current = setTimeout(() => {
			const params = new URLSearchParams(searchParams.toString());
			if (texto.trim()) params.set('busca', texto.trim());
			else params.delete('busca');
			params.set('pagina', '1');
			router.replace(`${pathname}?${params.toString()}`, { scroll: false });
		}, 350);
	}

	return (
		<div className="relative w-full sm:max-w-xs">
			<Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
			<Input
				type="search"
				aria-label={placeholder}
				value={valor}
				onChange={(e) => aoDigitar(e.target.value)}
				placeholder={placeholder}
				className="pl-8"
			/>
		</div>
	);
}
