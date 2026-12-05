import { MarcaProvider } from "@/components/brand/marca";
import { marcaPorTokenPublico } from "@/server/tenant";
import { CartaoCliente } from "./cartao-cliente";

export default async function CartaoPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  let marca = null;
  try {
    marca = await marcaPorTokenPublico(token, "cartao");
  } catch {
    // A página do cartão ainda pode exibir erros de conexão no cliente sem a marca carregada.
  }
  return <MarcaProvider marca={marca} plataforma={false}><CartaoCliente token={token} /></MarcaProvider>;
}
