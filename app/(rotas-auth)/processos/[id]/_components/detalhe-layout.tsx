'use client';

import { IProcessoDetalhe } from '@/types/processo-detalhe';
import { IPermissoesProcesso } from '@/types/permissoes-processo';
import { useEffect, useState } from 'react';
import { PageShell } from '@/components/page-shell';
import { DetalheHeader } from './detalhe-header';
import { DetalhePainel } from './detalhe-painel';
import { DetalheVnav } from './detalhe-vnav';
import { filtrarNavPorBusca } from './detalhe-nav';

export default function DetalheLayout({
	processo,
	permissoes,
}: {
	processo: IProcessoDetalhe;
	permissoes: IPermissoesProcesso;
}) {
	const [detalhe, setDetalhe] = useState(processo);
	const [activeId, setActiveId] = useState('processo');
	const [busca, setBusca] = useState('');

	// Ressincroniza quando a prop muda — ajuste durante o render (padrão do React), sem useEffect+setState.
	const [processoBase, setProcessoBase] = useState(processo);
	if (processo !== processoBase) {
		setProcessoBase(processo);
		setDetalhe(processo);
	}

	useEffect(() => {
		const handler = (e: KeyboardEvent) => {
			if (e.key === '/' && !(e.target instanceof HTMLInputElement)) {
				e.preventDefault();
				document.querySelector<HTMLInputElement>('[data-detalhe-busca]')?.focus();
			}
		};
		window.addEventListener('keydown', handler);
		return () => window.removeEventListener('keydown', handler);
	}, []);

	// Se a busca escondeu a seção ativa, ativa a primeira visível (ajuste durante o render; converge em 1 passo).
	const idsVisiveis = filtrarNavPorBusca(busca).flatMap((g) => g.itens.map((i) => i.id));
	if (idsVisiveis.length > 0 && !idsVisiveis.includes(activeId)) {
		setActiveId(idsVisiveis[0]);
	}

	return (
		<PageShell className="pb-10">
			<DetalheHeader
				processo={detalhe}
				busca={busca}
				onBusca={setBusca}
				onDetalheAtualizado={setDetalhe}
				podeRecalcular={permissoes.podeRecalcular}
				podeExcluir={permissoes.podeExcluir}
			/>

			<div className="flex flex-col gap-5 lg:flex-row lg:items-start">
				<DetalheVnav
					activeId={activeId}
					onSelect={setActiveId}
					detalhe={detalhe}
					busca={busca}
				/>
				<DetalhePainel
					secaoId={activeId}
					detalhe={detalhe}
					onDetalheAtualizado={setDetalhe}
					permissoes={permissoes}
				/>
			</div>
		</PageShell>
	);
}
