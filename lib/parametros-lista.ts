/** Lê `?pagina=&limite=&busca=` de uma página de listagem (valores inválidos viram o padrão). */
export function lerParametrosLista(params: { [key: string]: string | string[] | undefined }) {
	const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
	const pagina = Number.parseInt(um(params.pagina) ?? '', 10);
	const limite = Number.parseInt(um(params.limite) ?? '', 10);
	return {
		pagina: Number.isFinite(pagina) && pagina > 0 ? pagina : 1,
		limite: Number.isFinite(limite) && limite > 0 ? Math.min(limite, 1000) : 10,
		busca: (um(params.busca) ?? '').trim(),
	};
}
