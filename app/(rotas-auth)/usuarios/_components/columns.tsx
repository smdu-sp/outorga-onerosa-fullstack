/** @format */

'use client';

import { Badge } from '@/components/ui/badge';
import { IUsuario } from '@/types/usuario';
import { ColumnDef } from '@tanstack/react-table';
import ModalUpdateCreate from './modal-update-create';
import ModalDelete from './modal-delete';

export const columns: ColumnDef<IUsuario>[] = [
	{
		accessorKey: 'nome',
		header: 'Nome',
	},
	{
		accessorKey: 'login',
		header: 'Usuário',
	},
	{
		accessorKey: 'email',
		header: 'E-mail',
	},
	{
		// Primeiro acesso via LDAP cria o usuário inativo: destaca quem espera o admin clicar em "Ativar".
		accessorKey: 'status',
		header: 'Situação',
		cell: ({ row }) =>
			row.original.status ? (
				<Badge variant='secondary'>Ativo</Badge>
			) : (
				<Badge variant='outline' className='border-amber-500/50 text-amber-600 dark:text-amber-400'>
					Aguardando ativação
				</Badge>
			),
	},
	{
		accessorKey: 'actions',
		header: () => <p></p>,
		cell: ({ row }) => {
			return (
				<div
					className='flex gap-2 items-center justify-end'
					key={row.id}>
					<ModalUpdateCreate
						user={row.original}
						isUpdating={true}
					/>
					<ModalDelete status={!row.original.status} id={row.original.id} nome={row.original.nome} />
				</div>
			);
		},
	},
];
