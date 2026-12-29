const fs = require("node:fs");
async function exportReports() {
  const browser = await require("playwright-core").chromium.launch({
    channel: "msedge",
  });
  try {
    const page = await browser.newPage();
    for (const file of ["../docs/Security", "../security/Assessment"]) {
      const source = fs.readFileSync(file + ".md", "utf8");
      const html = source
        .split("\n")
        .map((line) => {
          const tag = line.startsWith("# ")
            ? "h1"
            : line.startsWith("## ")
              ? "h2"
              : line.startsWith("### ")
                ? "h3"
                : "p";
          return (
            "<" +
            tag +
            ">" +
            line
              .replace(/^#+ /, "")
              .replaceAll("&", "&amp;")
              .replaceAll("<", "&lt;") +
            "</" +
            tag +
            ">"
          );
        })
        .join("");
      await page.setContent(
        "<style>body{font:11pt/1.55 Segoe UI;color:#20334c}h1{border-top:6px solid #058679;padding-top:16px}h2,h3{color:#076d74;break-after:avoid}p{break-inside:avoid}</style>" +
          html,
      );
      await page.pdf({
        path: file + ".pdf",
        format: "A4",
        margin: { top: "18mm", bottom: "18mm", left: "20mm", right: "20mm" },
      });
    }
  } finally {
    await browser.close();
  }
}
exportReports().catch(() => {
  console.error("Export failed");
  process.exitCode = 1;
});
