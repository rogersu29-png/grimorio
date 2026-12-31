import { Swords } from "lucide-react";
import { TopActions } from "../components/TopActions";
import { Button } from "../components/ui/button";
import { Empty } from "../components/ui/display";

/** Vacía a propósito desde el 31 de diciembre de 2026: aquí irá el juego, que se hará más adelante. Lo que había está en el historial, en 0d60c6b. */
export function SimulationView() {
  return (
    <div className="simulation flex flex-col gap-6">
      <div className="flex items-center justify-between"><h1>Simulación</h1><TopActions /></div>
      <Empty icon={<Swords size={32} strokeWidth={1.5} />} title="Aquí irá el juego" text="Será un juego de Magic para probar tus mazos. Todavía no está hecho."><Button asChild variant="outline"><a href="#/mazos">Ver mazos</a></Button></Empty>
    </div>
  );
}
