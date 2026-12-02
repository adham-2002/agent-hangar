import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: {
    // SkillMarkdown.compat.test.tsx does a vi.resetModules() + dynamic
    // import of the whole remark/react-markdown tree, which can take well
    // over vitest's 5s default on a cold module graph (seen locally and in
    // CI). 20s gives real work room without masking a genuine hang.
    testTimeout: 20000,
  },
});
