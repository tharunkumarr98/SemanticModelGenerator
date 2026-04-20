import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { getWorkspaces, getDatasetsInWorkspace, isWorkspacePremium } from "@/lib/powerbi";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const accessToken = (session as any).accessToken as string;

  try {
    const workspaces = await getWorkspaces(accessToken);

    // Enrich with dataset counts and premium status in parallel (up to 5 at once)
    const enriched = await Promise.all(
      workspaces.map(async (ws) => {
        try {
          const [datasets, isPremium] = await Promise.all([
            getDatasetsInWorkspace(ws.id, accessToken),
            isWorkspacePremium(ws.id, accessToken),
          ]);
          return {
            ...ws,
            datasetCount: datasets.length,
            isPremium,
          };
        } catch {
          return { ...ws, datasetCount: 0, isPremium: false };
        }
      })
    );

    return NextResponse.json({ workspaces: enriched });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
