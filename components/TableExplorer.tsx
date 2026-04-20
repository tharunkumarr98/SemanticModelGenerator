"use client";

import { useState } from "react";
import { ChevronRight, ChevronDown, Table2, Hash, Sigma, EyeOff } from "lucide-react";
import type { ModelTable } from "@/types";

interface Props {
  tables: ModelTable[];
}

const DATA_TYPE_ICONS: Record<string, string> = {
  string: "ABC",
  int64: "123",
  double: "1.0",
  boolean: "T/F",
  dateTime: "📅",
  binary: "bin",
};

export default function TableExplorer({ tables }: Props) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  function toggle(name: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      next.has(name) ? next.delete(name) : next.add(name);
      return next;
    });
  }

  if (tables.length === 0) {
    return (
      <div className="text-sm text-gray-500 text-center py-8">
        No table schema available via REST API.
        <br />
        <span className="text-xs">
          Full schema requires XMLA or push dataset.
        </span>
      </div>
    );
  }

  return (
    <div className="divide-y divide-gray-100">
      {tables.map((table) => {
        const isOpen = expanded.has(table.name);
        const colCount = table.columns?.length ?? 0;
        const measureCount = table.measures?.length ?? 0;

        return (
          <div key={table.name}>
            <button
              onClick={() => toggle(table.name)}
              className="w-full flex items-center gap-2 px-3 py-2.5 hover:bg-gray-50 text-left transition-colors"
            >
              {isOpen ? (
                <ChevronDown className="w-3.5 h-3.5 text-gray-400 shrink-0" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 text-gray-400 shrink-0" />
              )}
              <Table2 className="w-4 h-4 text-blue-500 shrink-0" />
              <span className="text-sm font-medium text-gray-800 flex-1">{table.name}</span>
              {table.isHidden && <EyeOff className="w-3.5 h-3.5 text-gray-400" />}
              <span className="text-xs text-gray-400">
                {colCount}c {measureCount > 0 ? `${measureCount}m` : ""}
              </span>
            </button>

            {isOpen && (
              <div className="pl-8 pb-2">
                {/* Columns */}
                {(table.columns ?? []).map((col) => (
                  <div
                    key={col.name}
                    className="flex items-center gap-2 px-3 py-1.5 hover:bg-gray-50 rounded"
                  >
                    <Hash className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                    <span className="text-xs text-gray-700 flex-1">{col.name}</span>
                    {col.isHidden && <EyeOff className="w-3 h-3 text-gray-300" />}
                    <span className="text-xs font-mono text-gray-400">
                      {DATA_TYPE_ICONS[col.dataType] ?? col.dataType}
                    </span>
                  </div>
                ))}

                {/* Measures */}
                {(table.measures ?? []).map((m) => (
                  <div
                    key={m.name}
                    className="flex items-start gap-2 px-3 py-1.5 hover:bg-gray-50 rounded"
                  >
                    <Sigma className="w-3.5 h-3.5 text-purple-500 shrink-0 mt-0.5" />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs text-gray-700">{m.name}</p>
                      <p className="text-xs font-mono text-gray-400 truncate">{m.expression}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
