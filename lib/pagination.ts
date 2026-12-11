/** Normaliza página/limite recebidos (valores ausentes, zero ou negativos viram o padrão). */
export function verificaPagina(pagina: number, limite: number): [number, number] {
	if (!pagina || pagina < 1) pagina = 1;
	if (!limite || limite < 1) limite = 10;
	return [pagina, limite];
}

/** Se a página pedida passou do fim (ex.: trocou o limite), volta para a última página existente. */
export function verificaLimite(pagina: number, limite: number, total: number): [number, number] {
	if ((pagina - 1) * limite >= total) pagina = Math.ceil(total / limite) || 1;
	return [pagina, limite];
}

/** Até 3 números de página visíveis ao redor da atual (componente Pagination). */
export function paginasVisiveis(pagina: number, limite: number, total: number): number[] {
	const ultima = Math.max(1, Math.ceil(total / limite));
	const atual = Math.min(Math.max(1, pagina), ultima);
	if (ultima <= 3) return Array.from({ length: ultima }, (_, i) => i + 1);
	if (atual <= 2) return [1, 2, 3];
	if (atual >= ultima) return [ultima - 2, ultima - 1, ultima];
	return [atual - 1, atual, atual + 1];
}

/** Texto "1 a 10 de 42" (ou "0 de 0"). */
export function faixaRegistros(pagina: number, limite: number, total: number): string {
	if (total <= 0) return '0 de 0';
	const inicio = (pagina - 1) * limite + 1;
	const fim = Math.min(pagina * limite, total);
	return `${inicio} a ${fim} de ${total}`;
}
