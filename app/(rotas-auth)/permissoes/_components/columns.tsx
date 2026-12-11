/** @format */

'use client';

import { IPermissao } from '@/types/permissao';
import { ColumnDef } from '@tanstack/react-table';
import ModalUpdateCreate from './modal-update-create';
import ModalDelete from './modal-delete';

export const columns: ColumnDef<IPermissao>[] = [
	{
		accessorKey: 'nome',
		header: 'Nome',
	},
	{
		accessorKey: 'permissao',
		header: 'Permissão',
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
							permissao={row.original}
							isUpdating={true}
							rotuloAcessivel={`Editar ${row.original.nome}`}
						/>
						<ModalDelete id={row.original.id} nome={row.original.nome} />
					</div>
				);
			},
		},
];
