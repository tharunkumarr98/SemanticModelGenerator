"use client";

import Link from "next/link";
import { Database, Layers, Zap, Building2 } from "lucide-react";
import { Badge, Card } from "./Navigation";
import type { Workspace } from "@/types";

interface Props {
  workspace: Workspace & { datasetCount?: number; isPremium?: boolean };
}

export default function WorkspaceCard({ workspace }: Props) {
  return (
    <Card className="p-4 hover:shadow-md hover:border-brand-300 transition-all cursor-pointer">
      <Link href={`/workspace/${workspace.id}`} className="block">
        <div className="flex items-start justify-between mb-3">
          <div className="w-9 h-9 rounded-lg bg-brand-50 flex items-center justify-center">
            <Building2 className="w-5 h-5 text-brand-600" />
          </div>
          <div className="flex gap-1.5 flex-wrap justify-end">
            {workspace.isPremium && <Badge variant="premium">Premium</Badge>}
            {workspace.type && (
              <Badge variant="muted">{workspace.type}</Badge>
            )}
          </div>
        </div>

        <h3 className="font-medium text-gray-900 text-sm leading-tight mb-1">
          {workspace.name}
        </h3>
        <p className="text-xs text-gray-500 font-mono truncate mb-3">{workspace.id}</p>

        <div className="flex items-center gap-3 text-xs text-gray-500">
          <span className="flex items-center gap-1">
            <Database className="w-3.5 h-3.5" />
            {workspace.datasetCount ?? 0} model{workspace.datasetCount !== 1 ? "s" : ""}
          </span>
          {workspace.isPremium && (
            <span className="flex items-center gap-1 text-amber-600">
              <Zap className="w-3.5 h-3.5" />
              XMLA enabled
            </span>
          )}
        </div>
      </Link>
    </Card>
  );
}
