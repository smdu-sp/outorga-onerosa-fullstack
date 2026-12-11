'use client';

import type { SecaoDetalhe } from '@/app/(rotas-auth)/_components/processo-detalhe-secoes';
import {
	INCIDENCIA_COTA,
	LABELS_ENDERECO,
	LABELS_LICENCA,
	MACROAREA_OPCOES,
	MACROZONA_OPCOES,
	ORIGEM_MONITORAMENTO,
	SITUACAO_MONITORAMENTO,
	SUBSETOR_OPCOES,
	TIPO_LICENCA,
	TIPOLOGIA_USO_OODC,
} from '@/app/(rotas-auth)/_components/processo-detalhe-labels';
import { Input } from '@/components/ui/input';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { CAMPOS_DATA_CIVIL, dataCivilParaInput, ehCampoDataCivil } from '@/lib/datas';
import { cn } from '@/lib/utils';
import { salvarSecao } from '@/services/monitoramento/server-functions/salvar-secao';
import { IProcessoDetalhe } from '@/types/processo-detalhe';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { useCallback, useRef, useState, useTransition } from 'react';
import { toast } from 'sonner';

const CAMPOS_IGNORADOS = new Set([
	'id',
	'processo_id',
	'monitoramento_ficha_id',
	'criado_em',
	'alterado_em',
]);

const CAMPOS_TEXTAREA = new Set([
	'processo_modificativo',
	'proprietario_interessado',
	'observacao_historico',
	'solicitacao_dsiz',
	'preenchimento_qgis',
	'lote_cadastrado',
	'lote_atualizado',
	'nome',
	'uso_r_hmp_his',
	'uso_nr',
]);

const CAMPOS_DATA = CAMPOS_DATA_CIVIL;

const CAMPOS_ENUM: Record<string, Record<string, string>> = {
	incidencia_cota_solidariedade: INCIDENCIA_COTA,
	situacao: SITUACAO_MONITORAMENTO,
	origem: ORIGEM_MONITORAMENTO,
	tipo: TIPO_LICENCA,
	tipologia_uso_oodc: TIPOLOGIA_USO_OODC,
	macrozona: MACROZONA_OPCOES,
	macroarea: MACROAREA_OPCOES,
	subsetor: SUBSETOR_OPCOES,
};

function valorParaInput(chave: string, valor: unknown): string {
	if (valor === null || valor === undefined || valor === '') return '';
	if (ehCampoDataCivil(chave) || CAMPOS_DATA.has(chave)) {
		return dataCivilParaInput(valor);
	}
	if (typeof valor === 'string') return valor;
	return String(valor);
}

function valoresIguais(a: unknown, b: unknown): boolean {
	return valorParaInput('', a).trim() === valorParaInput('', b).trim();
}

export function CampoEditavel({
	chave,
	label,
	valor,
	onSalvar,
	salvando,
	enumOpcoes: enumOpcoesProp,
}: {
	chave: string;
	label: string;
	valor: unknown;
	onSalvar: (chave: string, valor: string) => void;
	salvando: boolean;
	enumOpcoes?: Record<string, string>;
}) {
	const [local, setLocal] = useState(() => valorParaInput(chave, valor));
	// Valor salvo (base de comparação do commit). Ressincroniza quando a prop muda — ajuste durante o render (padrão do React), sem useEffect+setState.
	const [origem, setOrigem] = useState(() => ({ chave, valor, texto: valorParaInput(chave, valor) }));
	if (origem.chave !== chave || origem.valor !== valor) {
		const texto = valorParaInput(chave, valor);
		setOrigem({ chave, valor, texto });
		setLocal(texto);
	}

	const commit = () => {
		if (valoresIguais(local, origem.texto)) return;
		onSalvar(chave, local);
	};

	const enumOpcoes = enumOpcoesProp ?? CAMPOS_ENUM[chave];
	const inputClass =
		'h-9 rounded-md border border-border bg-background px-3 text-sm shadow-none focus-visible:ring-1';

	if (enumOpcoes) {
		return (
			<div className="flex flex-col gap-1.5">
				<label className="text-[10.5px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">
					{label}
				</label>
				<Select
					value={local || undefined}
					onValueChange={(v) => {
						setLocal(v);
						if (!valoresIguais(v, origem.texto)) onSalvar(chave, v);
					}}
					disabled={salvando}>
					<SelectTrigger className={cn(inputClass, 'w-full')}>
						<SelectValue placeholder="—" />
					</SelectTrigger>
					<SelectContent>
						{Object.entries(enumOpcoes).map(([k, rotulo]) => (
							<SelectItem key={k} value={k}>
								{rotulo}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</div>
		);
	}

	if (CAMPOS_TEXTAREA.has(chave)) {
		return (
			<div className="flex flex-col gap-1.5 sm:col-span-2">
				<label className="text-[10.5px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">
					{label}
				</label>
				<Textarea
					value={local}
					onChange={(e) => setLocal(e.target.value)}
					onBlur={commit}
					disabled={salvando}
					rows={3}
					className="resize-y text-sm"
				/>
			</div>
		);
	}

	return (
		<div className="flex flex-col gap-1.5">
			<label className="text-[10.5px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">
				{label}
			</label>
			<div className="relative">
				<Input
					type={CAMPOS_DATA.has(chave) ? 'date' : 'text'}
					value={local}
					onChange={(e) => setLocal(e.target.value)}
					onBlur={commit}
					onKeyDown={(e) => {
						if (e.key === 'Enter') e.currentTarget.blur();
					}}
					disabled={salvando}
					className={inputClass}
				/>
				{salvando && (
					<Loader2 className="absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-muted-foreground" />
				)}
			</div>
		</div>
	);
}

function useSalvarSecao(
	processoId: string,
	secaoId: string,
	onAtualizado: (detalhe: IProcessoDetalhe) => void,
) {
	const [pending, startTransition] = useTransition();
	const salvandoRef = useRef(false);

	const salvar = useCallback(
		(payload: Record<string, unknown> | Record<string, unknown>[]) => {
			if (salvandoRef.current) return;
			salvandoRef.current = true;

			startTransition(async () => {
				try {
					const resp = await salvarSecao(processoId, secaoId, payload);
					if (!resp.ok || !resp.data) {
						toast.error(resp.error ?? 'Erro ao salvar.');
						return;
					}
					onAtualizado(resp.data);
					toast.success('Salvo.');
				} finally {
					salvandoRef.current = false;
				}
			});
		},
		[onAtualizado, processoId, secaoId],
	);

	return { salvar, pending };
}

function CamposGridEditavel({
	secaoId,
	processoId,
	dados,
	labels,
	onAtualizado,
}: {
	secaoId: string;
	processoId: string;
	dados: Record<string, unknown> | null | undefined;
	labels: Record<string, string>;
	onAtualizado: (detalhe: IProcessoDetalhe) => void;
}) {
	const [valores, setValores] = useState<Record<string, unknown>>(() => ({ ...(dados ?? {}) }));

	// Ressincroniza quando a prop muda — ajuste durante o render (padrão do React), sem useEffect+setState.
	const [dadosBase, setDadosBase] = useState(dados);
	if (dados !== dadosBase) {
		setDadosBase(dados);
		setValores({ ...(dados ?? {}) });
	}

	const { salvar, pending } = useSalvarSecao(processoId, secaoId, onAtualizado);

	const handleSalvar = (chave: string, valor: string) => {
		const next = { ...valores, [chave]: valor };
		setValores(next);
		salvar(next);
	};

	const entradas = Object.keys(labels).filter((chave) => !CAMPOS_IGNORADOS.has(chave));

	return (
		<div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
			{entradas.map((chave) => (
				<CampoEditavel
					key={chave}
					chave={chave}
					label={labels[chave]}
					valor={valores[chave]}
					onSalvar={handleSalvar}
					salvando={pending}
				/>
			))}
		</div>
	);
}

function TabelaEnderecosEditavel({
	secaoId,
	processoId,
	enderecos,
	labels,
	onAtualizado,
}: {
	secaoId: string;
	processoId: string;
	enderecos: Record<string, unknown>[];
	labels: Record<string, string>;
	onAtualizado: (detalhe: IProcessoDetalhe) => void;
}) {
	const [linhas, setLinhas] = useState<Record<string, unknown>[]>(() =>
		enderecos.length > 0 ? enderecos.map((e) => ({ ...e })) : [{ ordem: 1 }],
	);

	// Ressincroniza quando a prop muda — ajuste durante o render (padrão do React), sem useEffect+setState.
	const [enderecosBase, setEnderecosBase] = useState(enderecos);
	if (enderecos !== enderecosBase) {
		setEnderecosBase(enderecos);
		setLinhas(enderecos.length > 0 ? enderecos.map((e) => ({ ...e })) : [{ ordem: 1 }]);
	}

	const { salvar, pending } = useSalvarSecao(processoId, secaoId, onAtualizado);

	const atualizarCelula = (index: number, chave: string, valor: string) => {
		const next = linhas.map((linha, i) => (i === index ? { ...linha, [chave]: valor } : linha));
		setLinhas(next);
		salvar(next);
	};

	const adicionarEndereco = () => {
		setLinhas((prev) => [...prev, { ordem: prev.length + 1 }]);
	};

	const removerEndereco = (index: number) => {
		const next = linhas
			.filter((_, i) => i !== index)
			.map((linha, i) => ({ ...linha, ordem: i + 1 }));
		setLinhas(next);
		salvar(next);
	};

	const colunas = Object.keys(labels).filter((c) => !CAMPOS_IGNORADOS.has(c) && c !== 'ordem');

	return (
		<div className="space-y-4">
			{linhas.map((linha, index) => (
				<div key={index} className="rounded-md border p-4">
					<div className="mb-3 flex items-center justify-between">
						<p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
							Endereço {index + 1}
						</p>
						{linhas.length > 1 && (
							<Button
								variant="ghost"
								size="sm"
								className="h-7 gap-1.5 text-destructive hover:text-destructive"
								onClick={() => removerEndereco(index)}
								disabled={pending}>
								<Trash2 className="h-3.5 w-3.5" />
								Remover
							</Button>
						)}
					</div>
					<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
						{colunas.map((chave) => (
							<CampoEditavel
								key={chave}
								chave={chave}
								label={labels[chave]}
								valor={linha[chave]}
								onSalvar={(_, valor) => atualizarCelula(index, chave, valor)}
								salvando={pending}
							/>
						))}
					</div>
				</div>
			))}
			<Button
				variant="outline"
				size="sm"
				className="gap-1.5"
				onClick={adicionarEndereco}
				disabled={pending}>
				<Plus className="h-3.5 w-3.5" />
				Adicionar endereço
			</Button>
		</div>
	);
}

function TabelaLicencasEditavel({
	secaoId,
	processoId,
	licencas,
	labels,
	onAtualizado,
}: {
	secaoId: string;
	processoId: string;
	licencas: Record<string, unknown>[];
	labels: Record<string, string>;
	onAtualizado: (detalhe: IProcessoDetalhe) => void;
}) {
	const tiposPadrao = Object.keys(TIPO_LICENCA);
	const [linhas, setLinhas] = useState<Record<string, unknown>[]>(() => {
		if (licencas.length > 0) return licencas.map((l) => ({ ...l }));
		return tiposPadrao.map((tipo) => ({ tipo }));
	});

	// Ressincroniza quando a prop muda — ajuste durante o render (padrão do React), sem useEffect+setState.
	const [licencasBase, setLicencasBase] = useState(licencas);
	if (licencas !== licencasBase) {
		setLicencasBase(licencas);
		setLinhas(licencas.length > 0 ? licencas.map((l) => ({ ...l })) : tiposPadrao.map((tipo) => ({ tipo })));
	}

	const { salvar, pending } = useSalvarSecao(processoId, secaoId, onAtualizado);

	const atualizarCelula = (index: number, chave: string, valor: string) => {
		const next = linhas.map((linha, i) => (i === index ? { ...linha, [chave]: valor } : linha));
		setLinhas(next);
		const payload = next.filter(
			(l) => l.tipo && (l.numero || l.tipo_documento || l.data_expedicao),
		);
		salvar(payload);
	};

	const colunas = Object.keys(labels).filter((c) => !CAMPOS_IGNORADOS.has(c));

	return (
		<div className="space-y-4">
			{linhas.map((linha, index) => (
				<div key={String(linha.tipo ?? index)} className="rounded-md border p-4">
					<p className="mb-3 text-sm font-medium">
						{TIPO_LICENCA[String(linha.tipo)] ?? `Licença ${index + 1}`}
					</p>
					<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
						{colunas
							.filter((c) => c !== 'tipo')
							.map((chave) => (
								<CampoEditavel
									key={chave}
									chave={chave}
									label={labels[chave]}
									valor={linha[chave]}
									onSalvar={(_, valor) => atualizarCelula(index, chave, valor)}
									salvando={pending}
								/>
							))}
					</div>
				</div>
			))}
		</div>
	);
}

export function RenderSecaoMonitoramentoEditavel({
	secao,
	detalhe,
	onAtualizado,
}: {
	secao: SecaoDetalhe;
	detalhe: IProcessoDetalhe;
	onAtualizado: (detalhe: IProcessoDetalhe) => void;
}) {
	const processoId = detalhe.id;

	if (secao.tipo === 'enderecos') {
		return (
			<TabelaEnderecosEditavel
				secaoId={secao.id}
				processoId={processoId}
				enderecos={secao.getLista(detalhe) ?? []}
				labels={LABELS_ENDERECO}
				onAtualizado={onAtualizado}
			/>
		);
	}

	if (secao.tipo === 'licencas') {
		return (
			<TabelaLicencasEditavel
				secaoId={secao.id}
				processoId={processoId}
				licencas={secao.getLista(detalhe) ?? []}
				labels={LABELS_LICENCA}
				onAtualizado={onAtualizado}
			/>
		);
	}

	if (secao.tipo === 'grid') {
		return (
			<CamposGridEditavel
				secaoId={secao.id}
				processoId={processoId}
				dados={secao.getDados(detalhe)}
				labels={secao.labels}
				onAtualizado={onAtualizado}
			/>
		);
	}

	return null;
}
