export const config = {
  framework: 'vite',

  installCommand: 'npm ci --include=dev',

  buildCommand: 'npm run build -w frontend',

  outputDirectory: 'frontend/dist',

  rewrites: [
    {
      source: '/(.*)',
      destination: '/index.html',
    },
  ],
};