/**
 * GET /api/models/download-tmdl?config=<urlencoded JSON>
 *
 * Generates a ZIP file containing the full TMDL folder structure for the
 * composite model. The ZIP can be:
 *   - Opened directly in Tabular Editor 3 (File → Open → From Folder)
 *   - Saved as a source-control folder used by Power BI Desktop (TMDL format)
 *   - Deployed via pbi-tools: pbi-tools deploy <folder>
 *   - Deployed via SSMS / Azure Data Studio XMLA endpoint
 */

import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { buildTmdlFiles } from "@/lib/tmdl";
import type { CompositeModelConfig } from "@/types";
import JSZip from "jszip";

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session) {
    return new Response("Unauthorized", { status: 401 });
  }

  let config: CompositeModelConfig;
  try {
    config = await req.json();
  } catch {
    return new Response("Invalid JSON body", { status: 400 });
  }

  if (!config.name || !config.primarySource) {
    return new Response("Missing name or primarySource", { status: 400 });
  }

  const tmdlFiles = buildTmdlFiles(config);

  const zip = new JSZip();
  // Root folder named after the model
  const folder = zip.folder(config.name)!;

  for (const [filePath, content] of Object.entries(tmdlFiles)) {
    // filePath may include sub-dirs like "dataSources/Source.tmdl"
    const parts = filePath.split("/");
    if (parts.length === 1) {
      folder.file(filePath, content);
    } else {
      // Ensure sub-folder exists
      const subFolderName = parts.slice(0, -1).join("/");
      const fileName = parts[parts.length - 1];
      folder.folder(subFolderName)!.file(fileName, content);
    }
  }

  const zipBuffer = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });

  return new Response(new Uint8Array(zipBuffer), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${config.name}.tmdl.zip"`,
    },
  });
}
