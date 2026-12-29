import { useState } from "react";
import { errorText } from "../lib/api";
import { plural } from "../lib/cards";
import { heldHere } from "../lib/outbox";
import { auth } from "../lib/session";
import { Emblem, Wordmark } from "../components/Marca";
import { Button } from "../components/ui/button";
import { Notice } from "../components/ui/display";
import { Field, Input } from "../components/ui/fields";

type Mode = "in" | "up" | "forgot";

function spanish(e: unknown): string {
  const t = errorText(e);
  if (/invalid login/i.test(t)) return "El correo o la contraseña no son correctos.";
  if (/not confirmed/i.test(t)) return "Falta confirmar tu correo: abre el enlace que te hemos enviado.";
  if (/already registered/i.test(t)) return "Ya existe una cuenta con ese correo. Entra con ella.";
  if (/rate limit|too many|security purposes/i.test(t)) return "Demasiados intentos seguidos. Espera un poco y vuelve a probar.";
  if (/signups not allowed/i.test(t)) return "El registro de cuentas nuevas está cerrado.";
  if (/password/i.test(t)) return "Esa contraseña no es válida: usa al menos 8 caracteres y que no sea una muy común.";
  return t;
}

export function LoginView({ recovering, onRecovered }: { recovering: boolean; onRecovered: () => void }) {
  const [mode, setMode] = useState<Mode>("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [held] = useState(heldHere);
  const back = window.location.origin + window.location.pathname;

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      if (recovering) {
        const { error } = await auth.updateUser({ password });
        if (error) throw error;
        onRecovered();
      } else if (mode === "in") {
        const { error } = await auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else if (mode === "up") {
        const { data, error } = await auth.signUp({ email, password, options: { emailRedirectTo: back } });
        if (error) throw error;
        if (!data.session) {
          setInfo("Te hemos enviado un correo. Abre el enlace para confirmar la cuenta y después entra aquí.");
          setMode("in");
        }
      } else {
        const { error } = await auth.resetPasswordForEmail(email, { redirectTo: back });
        if (error) throw error;
        setInfo("Si hay una cuenta con ese correo, recibirás un enlace para cambiar la contraseña.");
      }
    } catch (e) {
      setError(spanish(e));
    } finally {
      setBusy(false);
    }
  };

  const title = recovering ? "Nueva contraseña" : mode === "in" ? "Entrar" : mode === "up" ? "Crear cuenta" : "Recuperar contraseña";
  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <form className="login-card flex w-full max-w-sm flex-col gap-4" onSubmit={(e) => void submit(e)}>
        <div className="mb-4 flex flex-col items-center gap-4 text-center">
          <span className="text-primary"><Emblem size={96} /></span>
          <h1><Wordmark height={52} /></h1>
          <p className="text-muted-foreground">Las cartas que tienes, las que te faltan y cuánto valen.</p>
        </div>
        {held > 0 && !recovering && <Notice>{plural(held, "cambio sin guardar espera", "cambios sin guardar esperan")} en este dispositivo. Entra con la misma cuenta y se enviará{held > 1 && "n"}.</Notice>}
        {!recovering && <Field label="Correo"><Input className="text-foreground" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>}
        {(recovering || mode !== "forgot") && (
          <Field label="Contraseña"><Input className="text-foreground" type="password" autoComplete={mode === "in" && !recovering ? "current-password" : "new-password"} required minLength={8}
            value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        )}
        {error && <Notice>{error}</Notice>}
        {info && <Notice good>{info}</Notice>}
        <Button type="submit" className="mt-2" disabled={busy}>{busy ? "Un momento…" : title}</Button>
        {!recovering && (
          <div className="flex flex-wrap justify-between gap-x-4">
            <Button variant="link" size="inline" onClick={() => { setMode(mode === "in" ? "up" : "in"); setError(null); }}>{mode === "in" ? "Crear cuenta" : "Ya tengo cuenta"}</Button>
            {mode === "in" && <Button variant="link" size="inline" onClick={() => { setMode("forgot"); setError(null); }}>He olvidado la contraseña</Button>}
          </div>
        )}
      </form>
    </main>
  );
}
