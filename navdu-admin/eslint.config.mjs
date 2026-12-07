import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) });
export default [
  { ignores: ["next-env.d.ts", ".next/**", ".next-qa/**", "node_modules/**", ".data/**", "drizzle/**"] },
  ...compat.extends("next/core-web-vitals", "next/typescript"),
];
