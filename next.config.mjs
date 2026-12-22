/** @type {import('next').NextConfig} */
const nextConfig = {
  eslint: { ignoreDuringBuilds: true },
  output: 'standalone',
  // Tailwind v4 + Next.js 15 compatibility
  transpilePackages: ['tailwindcss'],
};

export default nextConfig;
