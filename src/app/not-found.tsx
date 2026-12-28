import Link from "next/link";

export default function NaoEncontrada() {
  return (
    <div className="pagina pagina-estreita">
      <header className="cabecalho">
        <h1>Esta página não existe</h1>
        <p className="apoio">O endereço pode ter sido digitado errado ou a página mudou de lugar.</p>
      </header>
      <Link href="/" className="botao">
        Voltar ao briefing
      </Link>
    </div>
  );
}
