import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "bootstrap/dist/css/bootstrap.min.css";
import "./styles.css";
import { AdminPage } from "./pages/AdminPage";
import { DonatePage } from "./pages/DonatePage";
import { ResultPage } from "./pages/ResultPage";

// Three pages, so a plain path check is enough (no router library).
function App() {
  const path = window.location.pathname.replace(/\/+$/, "");
  if (path === "/donation/result") return <ResultPage />;
  if (path === "/admin") return <AdminPage />;
  return <DonatePage />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
