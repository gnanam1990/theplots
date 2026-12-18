import "./privateRenderer";
import "./tokens.css";
import "./site.css";
import "./ask.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { AskPanel } from "./AskPanel";

const mount = document.getElementById("ask-root");
if (mount) {
  createRoot(mount).render(
    <StrictMode>
      <AskPanel />
    </StrictMode>,
  );
}
