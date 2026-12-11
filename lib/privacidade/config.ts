/**
 * Dados do Aviso de Privacidade (LGPD — Lei 13.709/2018) deste sistema.
 *
 * Tudo marcado com PENDENTE precisa ser preenchido/validado com o Encarregado pelo
 * Tratamento de Dados Pessoais da secretaria ANTES de ir para produção.
 * `npm run privacidade:verificar` lista o que ainda está pendente.
 */
export const PENDENTE = 'PENDENTE' as const;

export const PRIVACIDADE = {
	sistema: 'Outorga Onerosa',
	/** Data da última revisão do aviso e da política (AAAA-MM-DD). Mudou o texto → atualize. */
	atualizadoEm: '2026-12-11',
	/**
	 * Versão da Política de Cookies. Aumente quando o inventário (lib/privacidade/cookies.ts)
	 * ganhar categoria ou finalidade nova: o banner volta a pedir consentimento a todos.
	 */
	versaoPolitica: 1,
	controlador: {
		nome: 'Prefeitura do Município de São Paulo — Secretaria Municipal de Urbanismo e Licenciamento (SMUL)',
		endereco: PENDENTE as string,
	},
	encarregado: {
		nome: PENDENTE as string,
		email: PENDENTE as string,
	},
	/** Canal oficial para o titular exercer os direitos do art. 18 (URL ou e-mail). */
	canalTitular: PENDENTE as string,
	/** Dados pessoais tratados pelo sistema (o padrão SMUL trata estes; acrescente os do domínio). */
	dados: [
		'Login de rede (RF), nome e e-mail institucional, obtidos do diretório corporativo (LDAP) no primeiro acesso',
		'Foto de perfil institucional, quando disponível no diretório',
		'Grupos e permissões de acesso atribuídos pelos administradores do sistema',
		'Registros técnicos de sessão (cookies estritamente necessários)',
		'Dados de processos de Outorga Onerosa: nome e CPF/CNPJ de interessados e proprietários, endereço e SQL dos imóveis, valores, parcelas e pagamentos',
	],
	finalidades: [
		'Autenticar servidores e controlar o acesso às funcionalidades conforme o perfil de cada um',
		'Registrar a autoria das operações realizadas no sistema',
		'Garantir a segurança e o funcionamento do sistema',
		'Controlar processos, parcelas e a arrecadação da Outorga Onerosa e gerar relatórios gerenciais',
	],
	/** Base legal (art. 7º / art. 23 da LGPD). Confirme com o Encarregado. */
	baseLegal: PENDENTE as string,
	/** Prazo de guarda (tabela de temporalidade do órgão). */
	retencao: PENDENTE as string,
	/** Com quem os dados são compartilhados. */
	compartilhamento: [
		'Serviço de autenticação corporativo da SMUL (SMUL Auth / LDAP), apenas para validar o login',
		'GeoSampa e serviço interno de cálculo de outorga, consultados pelo número SQL do imóvel',
	],
};

export type ConfigPrivacidade = typeof PRIVACIDADE;

/** Campos ainda PENDENTE (caminho legível), para a página e para o verificador. */
export function camposPendentes(config: ConfigPrivacidade = PRIVACIDADE): string[] {
	const pendentes: string[] = [];
	const visitar = (valor: unknown, caminho: string) => {
		if (valor === PENDENTE) pendentes.push(caminho);
		else if (Array.isArray(valor)) valor.forEach((v, i) => visitar(v, `${caminho}[${i}]`));
		else if (valor && typeof valor === 'object')
			for (const [k, v] of Object.entries(valor)) visitar(v, caminho ? `${caminho}.${k}` : k);
	};
	visitar(config, '');
	return pendentes;
}
