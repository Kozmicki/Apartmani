import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.js";
import AdminApp from "./admin/AdminApp.js";
import "bootstrap/dist/css/bootstrap.min.css";
import "./styles.css";
import "./admin/admin.css";

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    {window.location.pathname.startsWith("/admin") ? <AdminApp /> : <App />}
  </React.StrictMode>,
);
