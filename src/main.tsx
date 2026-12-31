import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import {portable} from "./lib/portable";
if(portable){
 document.documentElement.classList.add("phone");
 if((location.protocol==="https:" || location.hostname==="127.0.0.1") && "serviceWorker" in navigator)void navigator.serviceWorker.register("./sw.js").catch(()=>{});
}
import { App } from "./App";

declare global {
  interface Window {
    axiomDesktop?: {
      version: string;
      platform: string;
      openPath: (p: string) => Promise<void>;
      openExternal: (url: string) => Promise<void>;
      checkUpdates: () => Promise<{ status: string; version?: string }>;
      installUpdate: () => void;
      onUpdate: (cb: (info: { status: string; version?: string; percent?: number }) => void) => () => void;
      dataDir: () => Promise<string>;
    };
  }
}

if (window.axiomDesktop) document.documentElement.classList.add("desktop");
if (window.axiomDesktop?.platform === "darwin") document.documentElement.classList.add("mac");


createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
