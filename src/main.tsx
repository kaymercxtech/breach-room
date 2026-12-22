import { createRoot } from "react-dom/client";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import * as Sentry from "@sentry/react";
import App from "./App";
import "./style.css";

const dsn = import.meta.env.VITE_SENTRY_DSN;
if (dsn) Sentry.init({ dsn });

const convex = new ConvexReactClient(import.meta.env.VITE_CONVEX_URL as string);

createRoot(document.getElementById("root")!).render(
  <Sentry.ErrorBoundary fallback={<main><p>Something broke. Reload the page.</p></main>}>
    <ConvexProvider client={convex}><App /></ConvexProvider>
  </Sentry.ErrorBoundary>,
);
