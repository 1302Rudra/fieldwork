const origin = URL.parse(process.env.RENDER_API_ORIGIN || '');
if (!origin || origin.protocol !== 'https:' || origin.href !== origin.origin + '/') {
  throw new Error('Set RENDER_API_ORIGIN to the HTTPS origin of the Render API.');
}

export const config = {
  framework: 'vite',
  installCommand: 'npm ci --include=dev',
  buildCommand: 'npm run build -w frontend',
  outputDirectory: 'frontend/dist',
  rewrites: [
    { source: '/api/:path*', destination: origin.origin + '/api/:path*' },
    { source: '/uploads/:path*', destination: origin.origin + '/uploads/:path*' },
    { source: '/((?!api(?:/|$)|uploads(?:/|$)|assets(?:/|$)|.*\\.[^/]+$).*)', destination: '/index.html' },
  ],
};
