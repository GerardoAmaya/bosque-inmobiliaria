import type { NextConfig } from 'next';

const isDev = process.env.NODE_ENV === 'development';

// Content-Security-Policy estática (no por nonce): cacheComponents/PPR sirve un shell
// prerenderizado y los nonces exigen render dinámico en cada petición (ver
// node_modules/next/dist/docs/01-app/02-guides/content-security-policy.md). Por eso los
// scripts inline del runtime de Next (payload RSC) requieren 'unsafe-inline'; el resto de
// directivas sí es estricto: solo mismo origen, sin terceros, sin <object>, sin framing.
//   - 'wasm-unsafe-eval': decodificador meshopt (WebAssembly) de los .glb (EXT_meshopt_compression).
//   - blob:/data: en img/connect: GLTFLoader extrae texturas WebP a blob: y las lee con fetch
//     (ImageBitmapLoader); además detecta WebP con una imagen data:.
//   - worker-src blob:: por si three/drei crea workers desde blobs.
//   - 'unsafe-inline' en estilos: React/motion/drei <Html> usan atributos style.
//   - En dev: 'unsafe-eval' (React reconstruye stacks con eval) y ws: para el HMR.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "media-src 'self' blob:",
  `connect-src 'self' blob: data:${isDev ? ' ws: wss:' : ''}`,
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ['upgrade-insecure-requests']),
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), browsing-topics=()',
  },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  // HSTS solo en producción: en localhost (http) no aplica y fijarlo ensucia el navegador.
  ...(isDev ? [] : [{ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' }]),
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  // Explícito: sin source maps del navegador en producción (no exponer el código fuente).
  productionBrowserSourceMaps: false,
  turbopack: {
    rules: {
      // Tailwind procesa las hojas globales; los CSS Modules (asesor) quedan intactos.
      '*.css': {
        condition: { all: [{ not: 'foreign' }, { not: { path: /\.module\.css$/ } }] },
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
  async headers() {
    return [
      {
        // Cabeceras de seguridad en todas las rutas (páginas, API y estáticos).
        source: '/:path*',
        headers: securityHeaders,
      },
      {
        // Los modelos 3D no cambian entre despliegues: caché larga en el navegador.
        source: '/models/:file*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=2592000' }],
      },
    ];
  },
};

export default nextConfig;
