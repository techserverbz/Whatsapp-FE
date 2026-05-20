import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Allow the dev server to be accessed from other devices on the LAN
  // (phones/tablets) without Next blocking cross-origin dev asset requests.
  allowedDevOrigins: ["192.168.5.163", "192.168.5.0/24", "192.168.56.1"],
};

export default nextConfig;
