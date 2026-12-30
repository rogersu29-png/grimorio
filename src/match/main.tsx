// Entrada de la prueba suelta del juego. La app no la usa.
import { createRoot } from "react-dom/client";
import { Game } from "./Game.tsx";
import "./fonts.css";
import "./match.css";

createRoot(document.getElementById("juego")!).render(<Game />);
