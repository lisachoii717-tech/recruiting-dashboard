/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    // 데이터 관리 탭에서 여러 플랫폼 파일(지원자 수천 명)을 한 번에 검사·반영할 수 있게 넉넉히 둡니다.
    serverActions: { bodySizeLimit: "8mb" },
  },
};

export default nextConfig;
