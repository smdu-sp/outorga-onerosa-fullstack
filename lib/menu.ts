/**
 * Filtro do menu lateral por permissão. Esconder o item é só conforto visual —
 * a página e as actions continuam obrigadas a checar no servidor
 * (requirePermissaoPagina / requirePermissao).
 */
type ItemFiltravel = { permissao?: string; subItens?: { permissao?: string }[] };

/** Remove itens (e subitens) que o usuário não pode ver; grupos que ficarem vazios somem. */
export function filtrarMenu<T extends ItemFiltravel>(itens: T[], permissoes: readonly string[], dev: boolean): T[] {
	if (dev) return itens;
	const pode = (p?: string) => !p || permissoes.includes(p);
	return itens
		.filter((item) => pode(item.permissao))
		.map((item) => (item.subItens ? { ...item, subItens: item.subItens.filter((s) => pode(s.permissao)) } : item))
		.filter((item) => !item.subItens || item.subItens.length > 0);
}
