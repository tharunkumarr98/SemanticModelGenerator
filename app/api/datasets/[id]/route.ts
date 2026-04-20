import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import {
  getDataset,
  getDatasetDatasources,
  getDatasetTables,
  getTablesFromFabricDefinition,
} from "@/lib/powerbi";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const accessToken = (session as any).accessToken as string;
  const { id: datasetId } = await params;

  // workspaceId is needed for the Fabric getDefinition fallback
  const { searchParams } = new URL(req.url);
  const workspaceId = searchParams.get("workspaceId") ?? "";

  try {
    const [dataset, datasources, pbiTables] = await Promise.all([
      getDataset(datasetId, accessToken),
      getDatasetDatasources(datasetId, accessToken).catch(() => []),
      getDatasetTables(datasetId, accessToken).catch(() => []),
    ]);

    let tables: { name: string }[] = pbiTables;

    // The Power BI /tables endpoint returns nothing for most Desktop-published
    // models. If it came back empty, use the Fabric getDefinition API instead —
    // it reads the actual TMDL and extracts table names from the file paths.
    if (tables.length === 0 && workspaceId) {
      const fabricTableNames = await getTablesFromFabricDefinition(
        workspaceId,
        datasetId,
        accessToken
      ).catch(() => [] as string[]);

      tables = fabricTableNames.map((name) => ({ name }));
    }

    return NextResponse.json({ dataset, datasources, tables });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
