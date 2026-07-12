export default function Home(): React.ReactElement {
  return (
    <main className="min-h-screen flex items-center justify-center">
      <div className="text-center">
        <h1 className="text-5xl font-bold text-hextech-gold mb-4" style={{ fontFamily: "var(--font-cinzel)" }}>
          LoL Nexus AI
        </h1>
        <p className="text-xl text-steel">
          Análise de partidas e estatísticas de League of Legends com IA
        </p>
      </div>
    </main>
  );
}
