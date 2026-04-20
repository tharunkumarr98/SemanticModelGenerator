import { getServerSession } from "next-auth";
import { redirect, notFound } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { getDatasetsInWorkspace, getDatasetDatasources, isWorkspacePremium } from "@/lib/powerbi";
import SemanticModelCard from "@/components/SemanticModelCard";
import { Badge } from "@/components/Navigation";
import Link from "next/link";
import { ArrowLeft, Plus, Zap, Database } from "lucide-react";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function WorkspacePage({ params }: Props) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/");

  const accessToken = (session as any).accessToken as string;
  const { id: workspaceId } = await params;

  let datasets: any[] = [];
  let isPremium = false;
  let error: string | null = null;

  try {
    [datasets, isPremium] = await Promise.all([
      getDatasetsInWorkspace(workspaceId, accessToken),
      isWorkspacePremium(workspaceId, accessToken),
    ]);

    // Enrich with data sources
    datasets = await Promise.all(
      datasets.map(async (ds) => {
        try {
          const sources = await getDatasetDatasources(ds.id, accessToken);
          return { ...ds, dataSources: sources };
        } catch {
          return { ...ds, dataSources: [] };
        }
      })
    );
  } catch (err: unknown) {
    error = err instanceof Error ? err.message : "Failed to load datasets";
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="flex items-center gap-4 mb-6">
        <Link
          href="/dashboard"
          className="p-2 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
        </Link>
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1">
            <h1 className="text-xl font-bold text-gray-900">Workspace</h1>
            {isPremium && <Badge variant="premium">Premium / XMLA enabled</Badge>}
          </div>
          <p className="text-xs text-gray-400 font-mono">{workspaceId}</p>
        </div>
        <Link
          href={`/builder?workspaceId=${workspaceId}`}
          className="flex items-center gap-2 bg-brand-600 text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-brand-700 transition-colors shadow-sm"
        >
          <Plus className="w-4 h-4" /> New model
        </Link>
      </div>

      {/* Premium banner */}
      {isPremium && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 mb-6 flex items-center gap-2 text-sm text-amber-800">
          <Zap className="w-4 h-4 text-amber-500 shrink-0" />
          This workspace has Premium/PPU capacity — composite model deployment via XMLA is supported.
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-6 text-sm text-red-700">
          <strong>Error:</strong> {error}
        </div>
      )}

      {/* Model grid */}
      <div className="mb-3 flex items-center gap-2">
        <Database className="w-4 h-4 text-gray-400" />
        <h2 className="text-sm font-semibold text-gray-700">
          Semantic models ({datasets.length})
        </h2>
      </div>

      {datasets.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {datasets.map((ds) => (
            <SemanticModelCard key={ds.id} model={ds} workspaceId={workspaceId} />
          ))}
        </div>
      ) : !error ? (
        <div className="text-center py-16 text-gray-400">
          <Database className="w-12 h-12 mx-auto mb-4 opacity-30" />
          <p className="text-sm">No semantic models in this workspace.</p>
        </div>
      ) : null}
    </div>
  );
}
