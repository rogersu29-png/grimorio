import { useState } from "react";
import { errorText, supabase } from "../lib/api";
import { Emblem, Wordmark } from "../components/Marca";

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
  const back = window.location.origin + window.location.pathname;

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      if (recovering) {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        onRecovered();
      } else if (mode === "in") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else if (mode === "up") {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: back } });
        if (error) throw error;
        if (!data.session) {
          setInfo("Te hemos enviado un correo. Abre el enlace para confirmar la cuenta y después entra aquí.");
          setMode("in");
        }
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: back });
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
    <main className="login">
      <form className="login-card" onSubmit={(e) => void submit(e)}>
        <Emblem size={120} />
        <h1><Wordmark height={62} /></h1>
        <p className="quiet">Tu biblioteca arcana: lo que tienes, lo que te falta y cuánto vale.</p>
        {!recovering && (
          <label className="field">Correo
            <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
        )}
        {(recovering || mode !== "forgot") && (
          <label className="field">Contraseña
            <input type="password" autoComplete={mode === "in" && !recovering ? "current-password" : "new-password"} required minLength={8}
              value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
        )}
        {error && <div className="notice" role="alert">{error}</div>}
        {info && <div className="notice good" role="status">{info}</div>}
        <button className="btn primary" disabled={busy}>{busy ? "Un momento…" : title}</button>
        {!recovering && (
          <div className="between">
            <button type="button" className="link" onClick={() => { setMode(mode === "in" ? "up" : "in"); setError(null); }}>
              {mode === "in" ? "Crear cuenta" : "Ya tengo cuenta"}
            </button>
            {mode === "in" && <button type="button" className="link" onClick={() => { setMode("forgot"); setError(null); }}>He olvidado la contraseña</button>}
          </div>
        )}
      </form>
    </main>
  );
}
