import { Search, Settings } from "lucide-react";
import { Button } from "./ui/button";

/** Arriba a la derecha de cada sección: la lupa abre el Archivista. En el PC, Ajustes está en el menú. */
export const TopActions = ({ ask = true }: { ask?: boolean }) => (
  <span className="-mr-2 flex shrink-0 items-center">
    {ask && <Button asChild variant="ghost" size="icon" className="text-foreground"><a href="#/archivista" aria-label="Buscar o preguntar"><Search size={20} strokeWidth={1.75} /></a></Button>}
    <Button asChild variant="ghost" size="icon" className="text-foreground md:hidden"><a href="#/ajustes" aria-label="Ajustes"><Settings size={20} strokeWidth={1.75} /></a></Button>
  </span>
);
