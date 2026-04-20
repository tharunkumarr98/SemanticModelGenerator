import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { deployCompositeModel } from "@/lib/powerbi";
import { buildTmslFromConfig, buildTmdlFiles } from "@/lib/tmdl";
import type { CompositeModelConfig } from "@/types";

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const accessToken = (session as any).accessToken as string;

  let config: CompositeModelConfig;
  try {
    config = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  if (!config.name || !config.targetWorkspaceId || !config.primarySource) {
    return NextResponse.json(
      { error: "Missing required fields: name, targetWorkspaceId, primarySource" },
      { status: 400 }
    );
  }

  // Build both representations:
  //   tmdlFiles  → sent to Fabric REST API (native TMDL)
  //   tmsl       → kept for reference / fallback
  const tmdlFiles = buildTmdlFiles(config);
  const tmsl = buildTmslFromConfig(config);

  // Deploy via Fabric REST API (supports TMDL natively, works for Premium + Fabric)
  const result = await deployCompositeModel(config, tmsl, accessToken, tmdlFiles);

  return NextResponse.json({ ...result, tmdlFiles });
}
