import type { NextConfig } from "next";
import { contentSecurityPolicy } from "./src/server/security/csp";

const supabaseUrl = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321");
const isLocalSupabase = ["127.0.0.1", "localhost"].includes(supabaseUrl.hostname);

const nextConfig: NextConfig = {
  cacheComponents: true,
  poweredByHeader: false,
  partialPrefetching: true,
  images: {
    // Only CMS photos from our own Supabase media bucket.
    remotePatterns: [
      {
        protocol: supabaseUrl.protocol.replace(":", "") as "http" | "https",
        hostname: supabaseUrl.hostname,
        port: supabaseUrl.port,
        pathname: "/storage/v1/object/public/media/**",
      },
    ],
    // Local development only: the Supabase stack runs on 127.0.0.1.
    dangerouslyAllowLocalIP: isLocalSupabase,
  },
  experimental: {
    // Media uploads are up to 5 MB; leave room for the form fields.
    serverActions: { bodySizeLimit: "6mb" },
    // Hostinger's build sandbox blocks the loopback sockets Turbopack uses to run the Tailwind loader in
    // child processes; worker threads avoid them. Node 24.13.1+ ignores this with a warning (safe fallback).
    turbopackPluginRuntimeStrategy: "workerThreads",
  },
  async headers() {
    const headers = [
      // For files the proxy skips. On pages the proxy replaces it with one that carries the visit's nonce.
      { key: "Content-Security-Policy", value: contentSecurityPolicy({ supabaseOrigin: supabaseUrl.origin, dev: process.env.NODE_ENV !== "production" }) },
      { key: "X-Content-Type-Options", value: "nosniff" },
      // Nobody should embed the site in a frame (clickjacking).
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), interest-cohort=()" },
    ];
    // HTTPS only: browsers ignore it on plain http, but keep it out of local development.
    if (process.env.NODE_ENV === "production") {
      headers.push({ key: "Strict-Transport-Security", value: "max-age=31536000" });
    }
    return [{ source: "/:path*", headers }];
  },
  async redirects() {
    // The room search now lives on the home page. Query strings (dates, guests) are carried over by Next.
    return [{ source: "/book", destination: "/#accommodation", permanent: false }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
