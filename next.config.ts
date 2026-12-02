import type { NextConfig } from "next";
const config: NextConfig = { serverExternalPackages: ["pg", "@electric-sql/pglite"], outputFileTracingIncludes: {"/api/*": ["./db/schema.sql"]} };
export default config;
