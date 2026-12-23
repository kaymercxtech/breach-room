import "./owner"; // first, so the private key never reaches the tools below
import { createRoot } from "react-dom/client";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import * as Sentry from "@sentry/react";
import { Analytics } from "@vercel/analytics/react";
import App from "./App";
import "@fontsource/barlow/400.css";
import "@fontsource/barlow/600.css";
import "@fontsource/barlow-condensed/700.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/700.css";
import "@fontsource/newsreader/400.css";
import "@fontsource/newsreader/700.css";
import "./style.css";

// A Sentry DSN is a public, send-only address, so it is safe in the repo.
const dsn = import.meta.env.VITE_SENTRY_DSN || (import.meta.env.PROD ? "https://a6e0323f2cb49f144c7ccca75cd2fdf7@o4512646111559680.ingest.us.sentry.io/4512646139346944" : undefined);
if (dsn) Sentry.init({ dsn, integrations: [Sentry.browserTracingIntegration()], tracesSampleRate: 1 });

const convex = new ConvexReactClient(import.meta.env.VITE_CONVEX_URL as string);

createRoot(document.getElementById("root")!).render(
  <Sentry.ErrorBoundary fallback={<main><p>Something broke. Reload the page.</p></main>}>
    <ConvexProvider client={convex}><App /></ConvexProvider>
    {/* Counts visits only. Room codes and anything else after the address are dropped. */}
    <Analytics beforeSend={(event) => ({ ...event, url: event.url.split(/[?#]/)[0] })} />
  </Sentry.ErrorBoundary>,
);
