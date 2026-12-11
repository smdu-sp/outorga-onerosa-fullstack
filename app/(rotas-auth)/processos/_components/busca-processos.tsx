/** @format */

'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Search, X } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { FormEvent, useState, useTransition } from 'react';

export default function BuscaProcessos() {
	const searchParams = useSearchParams();
	const router = useRouter();
	const pathname = usePathname();
	const [isPending, startTransition] = useTransition();
	const [termo, setTermo] = useState(searchParams.get('busca') ?? '');

	// Acompanha ?busca= quando a URL muda (voltar/avançar) — ajuste durante o render, sem useEffect+setState.
	const buscaUrl = searchParams.get('busca') ?? '';
	const [buscaBase, setBuscaBase] = useState(buscaUrl);
	if (buscaUrl !== buscaBase) {
		setBuscaBase(buscaUrl);
		setTermo(buscaUrl);
	}

	function aplicarBusca(value: string) {
		const params = new URLSearchParams(searchParams.toString());
		const trimmed = value.trim();

		if (trimmed) {
			params.set('busca', trimmed);
		} else {
			params.delete('busca');
		}

		params.set('pagina', '1');

		startTransition(() => {
			router.push(`${pathname}?${params.toString()}`);
		});
	}

	function handleSubmit(e: FormEvent) {
		e.preventDefault();
		aplicarBusca(termo);
	}

	function limpar() {
		setTermo('');
		aplicarBusca('');
	}

	const buscaAtiva = Boolean(searchParams.get('busca'));

	return (
		<form
			onSubmit={handleSubmit}
			className='flex gap-2 w-full max-w-md'
			role='search'
			aria-label='Pesquisa por número de processo'>
			<Input
				value={termo}
				onChange={(e) => setTermo(e.target.value)}
				placeholder='Digite o número do processo'
				className='bg-background'
				disabled={isPending}
			/>
			<Button
				type='submit'
				disabled={isPending}
				title='Pesquisar'>
				<Search />
			</Button>
			{buscaAtiva && (
				<Button
					type='button'
					variant='outline'
					onClick={limpar}
					disabled={isPending}
					title='Limpar pesquisa'>
					<X />
				</Button>
			)}
		</form>
	);
}
