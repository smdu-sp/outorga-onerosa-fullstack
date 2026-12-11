/** @format */
'use client'

import { Button } from '@/components/ui/button';
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from '@/components/ui/dialog';
import { Plus, SquarePen } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import FormGrupoPermissao from './form-grupo-permissao';
import { IGrupoPermissao } from '@/types/grupo-permissao';

export default function ModalUpdateAndCreate({
	isUpdating,
	grupoPermissao,
	trigger,
	rotuloAcessivel,
}: {
	isUpdating: boolean;
	grupoPermissao?: Partial<IGrupoPermissao>;
	trigger?: ReactNode;
	/** Nome do botão de ícone para leitores de tela (ex.: "Editar Administrador"). */
	rotuloAcessivel?: string;
}) {
	// Controlado: o formulário fecha o modal depois de salvar com sucesso.
	const [aberto, setAberto] = useState(false);
	return (
		<Dialog modal={false} open={aberto} onOpenChange={setAberto}>
			<DialogTrigger asChild>
				{trigger ?? (
					<Button
						size={'icon'}
						variant={'outline'}
						aria-label={rotuloAcessivel ?? (isUpdating ? 'Editar' : 'Criar')}
						title={isUpdating ? 'Editar' : 'Criar'}
						className={`${
							isUpdating
								? 'bg-background hover:bg-primary '
								: 'bg-primary hover:bg-primary hover:opacity-70'
						} group transition-all ease-linear duration-200`}>
						{isUpdating ? (
							<SquarePen
								size={24}
								className='text-primary group-hover:text-white group'
							/>
						) : (
							<Plus
								size={24}
								className=' text-white group'
							/>
						)}
					</Button>
				)}
			</DialogTrigger>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{isUpdating ? 'Editar ' : 'Criar '}Grupo de Permissão</DialogTitle>
					<DialogDescription>
						Gerencie as informações do grupo de permissão
					</DialogDescription>
				</DialogHeader>
				<FormGrupoPermissao
					grupoPermissao={grupoPermissao}
					isUpdating={isUpdating}
					onSuccess={() => setAberto(false)}
				/>
			</DialogContent>
		</Dialog>
	);
}
