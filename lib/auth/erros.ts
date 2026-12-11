import { CredentialsSignin } from 'next-auth';

/** Códigos devolvidos em `signIn(...).code` — a tela de login traduz em mensagens. */
export const CODIGO_USUARIO_PENDENTE = 'usuario_pendente';

/** Credenciais certas, mas o usuário está inativo (aguardando um admin ativar). */
export class UsuarioPendente extends CredentialsSignin {
	code = CODIGO_USUARIO_PENDENTE;
}
