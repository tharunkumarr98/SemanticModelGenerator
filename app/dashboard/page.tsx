import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { getWorkspaces, getDatasetsInWorkspace, isWorkspacePremium } from "@/lib/powerbi";
import WorkspaceCard from "@/components/WorkspaceCard";
import { Badge } from "@/components/Navigation";
import Link from "next/link";
import { Plus, Building2, Database } from "lucide-react";

export default async function DashboardPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/");

  const accessToken = (session as any).accessToken as string;

  let workspaces: any[] = [];
  let error: string | null = null;

  try {
    const ws = await getWorkspaces(accessToken);
    workspaces = await Promise.all(
      ws.map(async (w) => {
        try {
          const [datasets, isPremium] = await Promise.all([
            getDatasetsInWorkspace(w.id, accessToken),
            isWorkspacePremium(w.id, accessToken),
          ]);
          return { ...w, datasetCount: datasets.length, isPremium };
        } catch {
          return { ...w, datasetCount: 0, isPremium: false };
        }
      })
    );
  } catch (err: unknown) {
    error = err instanceof Error ? err.message : "Failed to load workspaces";
  }

  const totalModels = workspaces.reduce((acc, w) => acc + (w.datasetCount ?? 0), 0);
  const premiumWorkspaces = workspaces.filter((w) => w.isPremium).length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Workspaces</h1>
          <p className="text-sm text-gray-500 mt-1">
            Welcome back, {session.user?.name ?? session.user?.email}
          </p>
        </div>
        <Link
          href="/builder"
          className="flex items-center gap-2 bg-brand-600 text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-brand-700 transition-colors shadow-sm"
        >
          <Plus className="w-4 h-4" /> New composite model
        </Link>
      </div>

      {/* Stats bar */}
      <div className="grid grid-cols-3 gap-4 mb-8">
        {[
          { label: "Workspaces", value: workspaces.length, icon: Building2 },
          { label: "Semantic models", value: totalModels, icon: Database },
          { label: "Premium workspaces", value: premiumWorkspaces, icon: Building2 },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <div key={stat.label} className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 bg-brand-50 rounded-lg flex items-center justify-center">
                  <Icon className="w-5 h-5 text-brand-600" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-gray-900">{stat.value}</p>
                  <p className="text-xs text-gray-500">{stat.label}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Error state */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-6 text-sm text-red-700">
          <strong>Error:</strong> {error}
        </div>
      )}

      {/* Workspace grid */}
      {workspaces.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {workspaces.map((ws) => (
            <WorkspaceCard key={ws.id} workspace={ws} />
          ))}
        </div>
      ) : !error ? (
        <div className="text-center py-16 text-gray-400">
          <Building2 className="w-12 h-12 mx-auto mb-4 opacity-30" />
          <p className="text-sm">No workspaces found.</p>
        </div>
      ) : null}
    </div>
  );
}
