"use client";

import Link from "next/link";
import { Database, RefreshCw, ExternalLink, ArrowRight } from "lucide-react";
import { Badge, Card } from "./Navigation";
import type { SemanticModel } from "@/types";

interface Props {
  model: SemanticModel & { dataSources?: any[] };
  workspaceId: string;
  onSelectAsParent?: (model: SemanticModel) => void;
}

const SOURCE_TYPE_LABELS: Record<string, string> = {
  Sql: "SQL Server",
  OData: "OData",
  File: "File",
  AzureDataLakeStorage: "ADLS",
  Snowflake: "Snowflake",
  PowerBISemanticModel: "Semantic Model",
  SharePoint: "SharePoint",
  Web: "Web",
};

export default function SemanticModelCard({ model, workspaceId, onSelectAsParent }: Props) {
  const sourceTags = (model.dataSources ?? [])
    .map((ds: any) => SOURCE_TYPE_LABELS[ds.datasourceType] ?? ds.datasourceType)
    .filter((v, i, arr) => arr.indexOf(v) === i) // unique
    .slice(0, 3);

  return (
    <Card className="p-4">
      <div className="flex items-start justify-between mb-3">
        <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center">
          <Database className="w-4 h-4 text-blue-600" />
        </div>
        <div className="flex gap-1.5 flex-wrap justify-end">
          {model.isRefreshable && (
            <Badge variant="success">
              <RefreshCw className="w-2.5 h-2.5" />
              Refreshable
            </Badge>
          )}
          {model.targetStorageMode === "PremiumFiles" && (
            <Badge variant="premium">Premium</Badge>
          )}
        </div>
      </div>

      <h3 className="font-medium text-gray-900 text-sm leading-tight mb-1 truncate">
        {model.name}
      </h3>
      <p className="text-xs text-gray-400 font-mono truncate mb-2">{model.id}</p>

      {model.configuredBy && (
        <p className="text-xs text-gray-500 mb-2">by {model.configuredBy}</p>
      )}

      {sourceTags.length > 0 && (
        <div className="flex flex-wrap gap-1 mb-3">
          {sourceTags.map((tag) => (
            <Badge key={tag} variant="muted">{tag}</Badge>
          ))}
        </div>
      )}

      <div className="flex items-center gap-2 mt-3 pt-3 border-t border-gray-100">
        <Link
          href={`/model/${model.id}?workspaceId=${workspaceId}`}
          className="flex items-center gap-1 text-xs text-brand-600 hover:text-brand-700 font-medium"
        >
          Explore <ArrowRight className="w-3 h-3" />
        </Link>

        {onSelectAsParent && (
          <button
            onClick={() => onSelectAsParent(model)}
            className="ml-auto flex items-center gap-1 text-xs bg-brand-600 text-white px-2.5 py-1 rounded-md hover:bg-brand-700 transition-colors"
          >
            Use as parent
          </button>
        )}

        {model.webUrl && (
          <a
            href={model.webUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="ml-auto p-1 text-gray-400 hover:text-gray-600"
            title="Open in Power BI"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
      </div>
    </Card>
  );
}
