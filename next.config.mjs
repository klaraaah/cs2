/** @type {import('next').NextConfig} */
const nextConfig = {
  async redirects() {
    return [
      // /dashboard neexistuje jako route – přesměrovat na seznam dem
      { source: "/dashboard", destination: "/demo", permanent: false },
    ];
  },
};

export default nextConfig;
