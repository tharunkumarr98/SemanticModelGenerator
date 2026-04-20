/**
 * POST /api/models/debug-deploy
 *
 * Same as /api/models/create but returns the full raw request body sent to
 * Fabric and the complete raw response (status, headers, body) so you can
 * see exactly what is happening.
 */

import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { buildTmdlFiles, buildTmslFromConfig } from "@/lib/tmdl";
import type { CompositeModelConfig } from "@/types";

const FABRIC_BASE = "https://api.fabric.microsoft.com/v1";

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const accessToken = (session as any).accessToken as string;

  let config: CompositeModelConfig;
  try {
    config = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  // Build TMDL files
  const tmdlFiles = buildTmdlFiles(config);

  const parts = Object.entries(tmdlFiles).map(([path, content]) => ({
    path,
    payload: Buffer.from(content, "utf-8").toString("base64"),
    payloadType: "InlineBase64",
  }));

  const requestBody = {
    displayName: config.name,
    type: "SemanticModel",
    description: config.description ?? "",
    definition: { format: "TMDL", parts },
  };

  const endpoint = `${FABRIC_BASE}/workspaces/${config.targetWorkspaceId}/items`;

  // ── Make the call ─────────────────────────────────────────────────────────
  let rawStatus: number;
  let rawHeaders: Record<string, string> = {};
  let rawBody: string;

  try {
    const fabricRes = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(requestBody),
    });

    rawStatus = fabricRes.status;
    fabricRes.headers.forEach((value, key) => { rawHeaders[key] = value; });
    rawBody = await fabricRes.text();
  } catch (err: unknown) {
    return NextResponse.json({
      stage: "fetch_threw",
      error: err instanceof Error ? err.message : String(err),
    });
  }

  // ── Decode JWT to inspect scopes (no verification — just inspection) ──────
  let tokenClaims: Record<string, unknown> = {};
  try {
    const payload = accessToken.split(".")[1];
    const decoded = Buffer.from(payload, "base64").toString("utf-8");
    tokenClaims = JSON.parse(decoded);
  } catch {
    tokenClaims = { error: "could not decode token" };
  }

  const tokenScopes: string[] = typeof tokenClaims.scp === "string"
    ? tokenClaims.scp.split(" ")
    : [];

  const requiredScope = "Item.ReadWrite.All";
  const hasItemScope = tokenScopes.some(s =>
    s.toLowerCase().includes("item.readwrite")
  );

  // ── Return everything ─────────────────────────────────────────────────────
  return NextResponse.json({
    // ── Token scope diagnosis ──────────────────────────────────────────────
    tokenDiagnosis: {
      hasRequiredScope: hasItemScope,
      requiredScope,
      scopesInToken: tokenScopes,
      tokenAudience: tokenClaims.aud,
      tokenExpiry: tokenClaims.exp
        ? new Date((tokenClaims.exp as number) * 1000).toISOString()
        : null,
      upn: tokenClaims.upn ?? tokenClaims.preferred_username,
    },

    // ── Fabric API call ────────────────────────────────────────────────────
    request: {
      method: "POST",
      url: endpoint,
      bodyShape: {
        displayName: requestBody.displayName,
        type: requestBody.type,
        tmdlFileParts: parts.map((p) => p.path),
      },
    },
    response: {
      status: rawStatus,
      headers: rawHeaders,
      body: (() => {
        try { return JSON.parse(rawBody); } catch { return rawBody; }
      })(),
    },
  });
}
