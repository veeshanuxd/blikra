import { createRoot } from "react-dom/client";
import { NextApp } from "./next/NextApp";
import "./styles/index.css";

const path = window.location.pathname.replace(/\/$/, "") || "/";
if (path === "/next" || path.startsWith("/next/")) {
  window.history.replaceState(null, "", `/${window.location.search}${window.location.hash}`);
}

createRoot(document.getElementById("root")!).render(<NextApp />);
