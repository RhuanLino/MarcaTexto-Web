import type { NextConfig } from "next";

// Só na build do Docker (Dockerfile): endereço interno da greefy-api. O Next repassa
// /api/* para ela, e o navegador só conhece o endereço do site.
const apiProxy = process.env.API_PROXY_URL;

const nextConfig: NextConfig = {
  output: apiProxy ? "standalone" : undefined,
  cacheComponents: true,
  partialPrefetching: true,
  async rewrites() {
    return apiProxy ? [{ source: "/api/:path*", destination: `${apiProxy}/api/:path*` }] : [];
  },
  // endereço antigo dos flashcards, antes de virarem aba de Revisões
  async redirects() {
    return [{ source: "/flashcards/:path*", destination: "/revisoes/flashcards/:path*", permanent: false }];
  },
  // service worker sempre atualizado e sem cache do navegador (guia de PWA do Next)
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
};

export default nextConfig;
