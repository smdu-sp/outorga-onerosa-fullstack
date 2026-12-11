import { PrismaClient } from '@prisma/client';
import { limparTabelas, prepararBancoTeste, urlBancoTeste } from '../banco-teste';
import { USUARIOS } from './usuarios';

/** Chaves usadas pelo código (requirePermissao / usuarioPermitido / menu). */
const PERMISSOES = [
	'usuario_buscar_tudo', 'usuario_criar', 'usuario_atualizar', 'usuario_desativar', 'usuario_autorizar',
	'permissao_buscar_tudo', 'permissao_criar', 'permissao_atualizar', 'permissao_excluir',
	'grupo_permissao_buscar_tudo', 'grupo_permissao_criar', 'grupo_permissao_atualizar', 'grupo_permissao_excluir',
	'processos_ver_todos', 'processos_ver_quitados', 'processos_criar', 'processos_criar_geosampa',
	'processos_editar_dados_iniciais', 'processos_recalcular', 'processos_importar',
	'parcelas_editar', 'parcelas_reverter_antecipacao', 'monitoramento_editar', 'planejamento_orcamentario_editar',
];

/** Banco _test zerado com as permissões, o grupo Administrador (todas) e os usuários fixos. */
export default async function globalSetup() {
	prepararBancoTeste();
	const prisma = new PrismaClient({ datasourceUrl: urlBancoTeste() });
	try {
		await limparTabelas(prisma);
		await prisma.permissao.createMany({ data: PERMISSOES.map((permissao) => ({ permissao, nome: permissao })) });
		const admin = await prisma.grupoPermissao.create({
			data: { nome: 'Administrador', permissoes: { connect: PERMISSOES.map((permissao) => ({ permissao })) } },
		});
		for (const u of Object.values(USUARIOS)) {
			await prisma.usuario.create({
				data: {
					login: u.login,
					nome: u.nome,
					email: `${u.login}@teste.local`,
					status: u.status,
					dev: u.dev,
					...(u.admin && { grupos: { connect: { id: admin.id } } }),
				},
			});
		}
		// Massa para a paginação de permissões (24 + 1 = 25 registros → 5 páginas de 5).
		await prisma.permissao.create({ data: { permissao: 'zz_extra', nome: 'zz extra' } });
	} finally {
		await prisma.$disconnect();
	}
}
