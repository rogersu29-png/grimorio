import { Component } from "react";
import { Button } from "./ui/button";

/** Si algo falla al pintar, se dice y se puede volver, en vez de dejar la pantalla en blanco. */
export class Crash extends Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { document.getElementById("apertura")?.remove(); }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="grid min-h-dvh place-items-center p-6 text-center">
        <div className="flex max-w-sm flex-col items-center gap-3"><h1 className="text-3xl">Algo ha fallado</h1>
          <p className="text-muted-foreground">Tu colección está a salvo: esto solo afecta a la pantalla.</p>
          <Button className="mt-3" onClick={() => { window.location.hash = "#/portal"; window.location.reload(); }}>Volver a abrir</Button></div>
      </main>
    );
  }
}
