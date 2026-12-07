/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  outputFileTracingRoot: require('path').join(__dirname, '..'),
  // API proxy to gateway
  async rewrites() {
    const gatewayUrl = (process.env.API_GATEWAY_URL || process.env.NEXT_PUBLIC_API_GATEWAY_URL || 'http://localhost:3006').replace(/\/$/, '');
    return [
      {
        source: '/api/:path*',
        destination: `${gatewayUrl}/api/:path*`,
      },
      {
        source: '/docs',
        destination: `${gatewayUrl}/docs`,
      },
      {
        source: '/docs/:path*',
        destination: `${gatewayUrl}/docs/:path*`,
      },
    ];
  },
};

module.exports = nextConfig;
