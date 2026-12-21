import { readFile } from "node:fs/promises";
import { normalizePath } from "vite";
import { fileURLToPath } from "node:url";

// All languages use the same English lookup strings. Keep editable JSON in
// source and ship one shared, lazy key table instead of nine copies offline.
export function translationBundles() {
  const directory = normalizePath(fileURLToPath(new URL("../src/locales/", import.meta.url)));
  const shared = "virtual:guide-message-keys";
  let keys;
  return {
    name: "guide-translation-bundles",
    apply: "build",
    enforce: "post",
    resolveId(id) {
      if (id === shared) return "\0" + shared;
    },
    load(id) {
      if (id === "\0" + shared) return `export default ${JSON.stringify(keys)}`;
    },
    async transform(_, id) {
      if (!id.startsWith(directory) || !id.endsWith(".json")) return;
      const messages = JSON.parse(await readFile(id, "utf8"));
      const names = Object.keys(messages);
      keys ??= names;
      if (names.length !== keys.length || keys.some(key => !Object.hasOwn(messages, key))) {
        this.error("The offline languages must contain the same translations. Check " + id);
      }
      const values = keys.map(key => messages[key]);
      return {
        code: `import keys from "${shared}";
          const values = ${JSON.stringify(values)};
          export default Object.fromEntries(keys.map((key,i) => [key,values[i]]));`,
        map: {mappings:""},
      };
    },
  };
}
