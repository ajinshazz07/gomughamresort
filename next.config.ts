import type { NextConfig } from "next";

const supabaseUrl = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321");
const isLocalSupabase = ["127.0.0.1", "localhost"].includes(supabaseUrl.hostname);

const nextConfig: NextConfig = {
  cacheComponents: true,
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
