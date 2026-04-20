"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import ModelBuilder from "@/components/ModelBuilder";
import { Spinner } from "@/components/Navigation";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { Workspace, SemanticModel } from "@/types";

export default function BuilderPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [workspaces, setWorkspaces] = useState<(Workspace & { isPremium?: boolean })[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (status === "unauthenticated") router.push("/");
  }, [status, router]);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/api/workspaces");
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        setWorkspaces(data.workspaces ?? []);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Failed to load workspaces");
      } finally {
        setLoading(false);
      }
    }
    if (status === "authenticated") load();
  }, [status]);

  async function handleModelSearch(workspaceId: string): Promise<SemanticModel[]> {
    const res = await fetch(`/api/workspaces/${workspaceId}/datasets`);
    if (!res.ok) return [];
    const data = await res.json();
    return data.datasets ?? [];
  }

  if (status === "loading" || loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-center">
          <Spinner size="lg" />
          <p className="text-sm text-gray-400 mt-3">Loading workspaces…</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <div className="bg-red-50 border border-red-200 rounded-xl p-6">
          <p className="text-sm font-medium text-red-800 mb-2">Error loading workspaces</p>
          <p className="text-xs text-red-600">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="flex items-center gap-4 mb-8">
        <Link
          href="/dashboard"
          className="p-2 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
        </Link>
        <div>
          <h1 className="text-xl font-bold text-gray-900">New composite model</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Connect to an existing semantic model and optionally add more data sources.
          </p>
        </div>
      </div>

      {/* How it works */}
      <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 mb-8">
        <h3 className="text-xs font-semibold text-blue-800 mb-2">How composite models work</h3>
        <ol className="text-xs text-blue-700 space-y-1 list-decimal list-inside">
          <li>
            Pick an existing Power BI semantic model as the <strong>primary source</strong> (equivalent
            to connecting in Live mode in Desktop).
          </li>
          <li>
            Add optional <strong>additional sources</strong> (SQL, Snowflake, another semantic model…).
            This switches connectivity to DirectQuery, creating a composite model.
          </li>
          <li>
            Click <strong>Deploy</strong> to publish via XMLA endpoint (Premium / PPU workspaces), or
            <strong> Download TMSL</strong> to apply manually.
          </li>
        </ol>
      </div>

      <ModelBuilder workspaces={workspaces} onParentModelSearch={handleModelSearch} />
    </div>
  );
}
