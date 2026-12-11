/** @format */
'use client';
import { Button } from '@/components/ui/button';
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from '@/components/ui/dialog';
import * as usuario from '@/services/usuario';
import { Check, Loader2, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';

export default function ModalDelete({
	id,
	status,
	nome,
}: {
	id: string;
	/** true = usuário inativo (o botão ativa); false = ativo (o botão desativa). */
	status: boolean;
	nome?: string;
}) {
	const [isPending, startTransition] = useTransition();
	// Controlado: fecha ao concluir (aberto, o Dialog deixa o resto da página inerte).
	const [aberto, setAberto] = useState(false);
	const router = useRouter();

	async function handleDelete(id: string) {
		const resp = status
			? await usuario.autorizar(id)
			: await usuario.desativar(id);
		if (!resp.ok) {
			console.log(resp);
			toast.error('Algo deu errado', { description: resp.error });
		} else {
			toast.success(
				status ? 'Usuário ativado com sucesso' : 'Usuário desativado com sucesso',
			);
			setAberto(false);
			router.refresh();
		}
	}

	return (
		<Dialog open={aberto} onOpenChange={setAberto}>
			<DialogTrigger asChild>
				<Button
					size={'icon'}
					variant={'outline'}
					aria-label={`${status ? 'Ativar' : 'Desativar'} ${nome ?? 'usuário'}`}
					title={status ? 'Ativar' : 'Desativar'}
					className={`${
						status ? 'hover:bg-primary' : 'hover:bg-destructive'
					} cursor-pointer hover:text-white group transition-all ease-linear duration-200`}>
					{status ? (
						<Check
							size={24}
							className='text-primary dark:text-white group-hover:text-white group'
						/>
					) : (
						<Trash2
							size={24}
							className='text-destructive dark:text-white group-hover:text-white group'
						/>
					)}
				</Button>
			</DialogTrigger>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>
						{status ? 'Ativar Usuário' : 'Desativar Usuário'}
					</DialogTitle>
				</DialogHeader>
				{status ? (
					<p>Tem certeza que deseja ativar esse usuário?</p>
				) : (
					<p>Tem certeza que deseja desativar esse usuário? Ele perde o acesso imediatamente.</p>
				)}
				<DialogFooter>
					<div className='flex gap-2'>
						<DialogClose asChild>
							<Button
								id='close'
								variant={'outline'}>
								Voltar
							</Button>
						</DialogClose>
						<Button
							disabled={isPending}
							onClick={() =>
								startTransition(async () => {
									await handleDelete(id);
								})
							}
							type='submit'
							variant={status ? 'default' : 'destructive'}>
							{isPending ? (
								<Loader2 className='animate-spin' />
							) : status ? (
								'Ativar'
							) : (
								'Desativar'
							)}
						</Button>
					</div>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
