/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async redirects() {
    return [{ source: "/teacher/:path*", destination: "/guide/:path*", permanent: true }];
  },
};
export default nextConfig;
