/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // pdfkit ships .afm font files that Next's server bundler needs to trace as-is
  experimental: {
    outputFileTracingIncludes: {
      '/api/pdf': ['./node_modules/pdfkit/js/data/**'],
      '/api/research': ['./node_modules/pdfkit/js/data/**'],
    },
  },
};

module.exports = nextConfig;
