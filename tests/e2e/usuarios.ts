/** Usuários criados pelo global-setup do e2e (login local: qualquer senha serve; o login do formulário exige 7 caracteres). */
export const USUARIOS = {
	admin: { login: 'e2eadm1', nome: 'Ana Administradora', status: true, dev: false, admin: true },
	comum: { login: 'e2ecom1', nome: 'Caio Comum', status: true, dev: false, admin: false },
	alvo: { login: 'e2ealv1', nome: 'Alice Alvo', status: true, dev: false, admin: false },
	pendente: { login: 'e2epen1', nome: 'Pedro Pendente', status: false, dev: false, admin: false },
	dev: { login: 'e2edev1', nome: 'Diana Dev', status: true, dev: true, admin: false },
} as const;
