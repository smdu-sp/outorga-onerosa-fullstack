import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/auth";
import { sessaoAtiva } from "@/lib/auth/session";

export default async function RotasLivres({children}:{children: React.ReactNode}) {
  const session = await auth();
  // Mesmo critério do layout autenticado — com critérios diferentes, um usuário
  // desativado ficaria em loop entre / e /login.
  if (await sessaoAtiva(session)) redirect('/');
  return <>{children}</>;
}
