import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { getDatasetsInWorkspace, getDatasetDatasources, isWorkspacePremium } from "@/lib/powerbi";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const accessToken = (session as any).accessToken as string;
  const { id: workspaceId } = await params;

  try {
    const [datasets, isPremium] = await Promise.all([
      getDatasetsInWorkspace(workspaceId, accessToken),
      isWorkspacePremium(workspaceId, accessToken),
    ]);

    // Attach workspace premium flag and data source info
    const enriched = await Promise.all(
      datasets.map(async (ds) => {
        try {
          const sources = await getDatasetDatasources(ds.id, accessToken);
          return { ...ds, isPremium, dataSources: sources };
        } catch {
          return { ...ds, isPremium, dataSources: [] };
        }
      })
    );

    return NextResponse.json({ datasets: enriched, isPremium });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
