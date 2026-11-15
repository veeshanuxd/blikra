
import { createRoot } from "react-dom/client";
import App from "./app/App";
import { NextApp } from "./next/NextApp";
import "./styles/index.css";

const path = window.location.pathname.replace(/\/$/, "") || "/";
const root = createRoot(document.getElementById("root")!);
root.render(path === "/next" ? <NextApp /> : <App />);
  