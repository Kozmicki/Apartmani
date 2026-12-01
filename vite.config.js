import { defineConfig, transformWithOxc } from "vite";
import react from "@vitejs/plugin-react";

const jsxInJavaScript = {
  name: "jsx-in-javascript",
  enforce: "pre",
  async transform(code, id) {
    if (!id.includes("/src/") || !id.endsWith(".js") || !/<\/?[A-Za-z_$][\w.$:-]*(?:\s|\/?>)|<>/.test(code)) return null;

    const result = await transformWithOxc(code, id, {
      lang: "jsx",
      jsx: { runtime: "automatic", importSource: "react" },
    });
    return { code: result.code, map: result.map };
  },
};

export default defineConfig({
  plugins: [jsxInJavaScript, react()],
});
