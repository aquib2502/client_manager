import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/.next/**",
      "**/dist/**",
      "**/coverage/**",
      "prisma/migrations/**",
      "**/next-env.d.ts",
    ],
  },
  ...tseslint.configs.recommended,
);
