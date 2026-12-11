/** @format */

'use client';

import { Button } from '@/components/ui/button';
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from '@/components/ui/dialog';
import { IUsuario } from '@/types/usuario';
import { Plus, SquarePen } from 'lucide-react';
import type { ReactNode } from 'react';
import { useState } from 'react';
import FormUsuario from './form-usuario';

export default function ModalUpdateAndCreate({
	isUpdating,
	user,
	trigger,
}: {
	isUpdating: boolean;
	user?: Partial<IUsuario>;
	trigger?: ReactNode;
}) {
	const [open, setOpen] = useState(false);

	return (
		<Dialog
			modal={false}
			open={open}
			onOpenChange={setOpen}>
			<DialogTrigger asChild>
				{trigger ?? (
					<Button
						size={'icon'}
						variant={'outline'}
						aria-label={isUpdating ? `Editar ${user?.nome ?? 'usuário'}` : 'Criar usuário'}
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
								className='text-white group'
							/>
						)}
					</Button>
				)}
			</DialogTrigger>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{isUpdating ? 'Editar ' : 'Criar '}Usuário</DialogTitle>
					<DialogDescription>
						Gerencie as informações do usuário selecioando
					</DialogDescription>
				</DialogHeader>
				<FormUsuario
					user={user}
					isUpdating={isUpdating}
					onSuccess={() => setOpen(false)}
				/>
			</DialogContent>
		</Dialog>
	);
}
