import { mkdir, readFile, writeFile } from "node:fs/promises";
import { build } from "vite";

// Keep the practice scorer usable at grounds with no network coverage.
const { output } = await build({ build: { write: false, assetsInlineLimit: 1000000 } });
const script = output.find((item) => item.type === "chunk" && item.isEntry);
const css = output.find((item) => item.fileName.endsWith(".css"));
const logo = "data:image/svg+xml;base64," + (await readFile("public/pulse.svg")).toString("base64");
const licences = await Promise.all(
  [
    "@fontsource-variable/manrope",
    "@fontsource/barlow-condensed",
    "react",
    "react-dom",
    "react-router",
    "react-router-dom",
    "lucide-react",
    "scheduler",
  ].map(async (name) => {
    const text = await readFile(
      "node_modules/" + name + (name.startsWith("react-router") ? "/LICENSE.md" : "/LICENSE"),
      "utf8",
    );
    return name + "\n" + text.replaceAll("*/", "* /");
  }),
);
const js = script.code.replaceAll("/pulse.svg", logo).replaceAll("</script", "<\\/script");
const html = (await readFile("index.html", "utf8"))
  .replace("/pulse.svg", logo)
  .replace(
    '<script type="module" src="/src/main.jsx"></script>',
    () =>
      "<style>" +
      css.source +
      '</style><script type="module">/*' +
      licences.join("\n") +
      "*/\n" +
      js +
      "</script>",
  );
await mkdir("dist", { recursive: true });
await writeFile("dist/CricPulse.html", html);
