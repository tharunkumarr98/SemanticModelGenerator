/**
 * Power BI REST API client
 * Docs: https://learn.microsoft.com/en-us/rest/api/power-bi/
 *
 * Composite model deployment uses the Microsoft Fabric REST API
 * (api.fabric.microsoft.com) which accepts TMDL natively and works
 * with the same Power BI OAuth token for Premium / Fabric workspaces.
 * Docs: https://learn.microsoft.com/en-us/rest/api/fabric/semanticmodel
 */

import type {
  Workspace,
  SemanticModel,
  DataSource,
  ModelTable,
  PBIListResponse,
  DeployResult,
  CompositeModelConfig,
} from "@/types";

const PBI_BASE = "https://api.powerbi.com/v1.0/myorg";
const FABRIC_BASE = "https://api.fabric.microsoft.com/v1";

// ─── Generic fetch helpers ────────────────────────────────────────────────────

async function pbiGet<T>(path: string, accessToken: string): Promise<T> {
  const res = await fetch(`${PBI_BASE}${path}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    next: { revalidate: 0 },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Power BI API ${res.status}: ${text}`);
  }
  return res.json();
}

async function pbiPost<T>(path: string, accessToken: string, body: unknown): Promise<T> {
  const res = await fetch(`${PBI_BASE}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Power BI API ${res.status}: ${text}`);
  }
  const text = await res.text();
  return text ? JSON.parse(text) : ({} as T);
}

// ─── Workspaces ───────────────────────────────────────────────────────────────

export async function getWorkspaces(accessToken: string): Promise<Workspace[]> {
  const data = await pbiGet<PBIListResponse<Workspace>>("/groups", accessToken);
  return data.value;
}

// ─── Semantic Models ──────────────────────────────────────────────────────────

export async function getDatasetsInWorkspace(
  workspaceId: string,
  accessToken: string
): Promise<SemanticModel[]> {
  const data = await pbiGet<PBIListResponse<SemanticModel>>(
    `/groups/${workspaceId}/datasets`,
    accessToken
  );
  return data.value.map((d) => ({ ...d, workspaceId }));
}

export async function getDataset(datasetId: string, accessToken: string): Promise<SemanticModel> {
  return pbiGet<SemanticModel>(`/datasets/${datasetId}`, accessToken);
}

export async function getAllDatasets(accessToken: string): Promise<SemanticModel[]> {
  const data = await pbiGet<PBIListResponse<SemanticModel>>("/datasets", accessToken);
  return data.value;
}

// ─── Data Sources ─────────────────────────────────────────────────────────────

export async function getDatasetDatasources(
  datasetId: string,
  accessToken: string
): Promise<DataSource[]> {
  const data = await pbiGet<PBIListResponse<DataSource>>(
    `/datasets/${datasetId}/datasources`,
    accessToken
  );
  return data.value;
}

// ─── Tables / Schema ──────────────────────────────────────────────────────────

export async function getDatasetTables(
  datasetId: string,
  accessToken: string
): Promise<ModelTable[]> {
  const data = await pbiGet<PBIListResponse<ModelTable>>(
    `/datasets/${datasetId}/tables`,
    accessToken
  );
  return data.value;
}

// ─── DAX query execution ──────────────────────────────────────────────────────

export async function executeQuery(
  datasetId: string,
  daxQuery: string,
  accessToken: string
): Promise<unknown> {
  return pbiPost(`/datasets/${datasetId}/executeQueries`, accessToken, {
    queries: [{ query: daxQuery }],
    serializerSettings: { includeNulls: true },
  });
}

// ─── Table discovery via Fabric getDefinition (reliable fallback) ─────────────
/**
 * Extracts the list of table names from a Fabric semantic model by calling
 * POST /v1/workspaces/{workspaceId}/items/{itemId}/getDefinition and reading
 * the "definition/tables/<TableName>.tmdl" file paths from the TMDL payload.
 *
 * This works for ANY Fabric semantic model (including those created from
 * Power BI Desktop) and is far more reliable than the /datasets/{id}/tables
 * Power BI REST endpoint, which returns nothing for most published models.
 *
 * Returns table names in the order Fabric returns them.
 * Returns [] on any error (caller should fall back gracefully).
 */
export async function getTablesFromFabricDefinition(
  workspaceId: string,
  itemId: string, // same UUID as the Power BI dataset ID
  accessToken: string
): Promise<string[]> {
  const FABRIC_BASE = "https://api.fabric.microsoft.com/v1";

  async function fetchParts(): Promise<{ path: string }[]> {
    const res = await fetch(
      `${FABRIC_BASE}/workspaces/${workspaceId}/items/${itemId}/getDefinition`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ format: "TMDL" }),
      }
    );

    if (res.status === 200) {
      const data = await res.json();
      return data?.definition?.parts ?? [];
    }

    if (res.status === 202) {
      // Long-running operation — poll the result endpoint
      const operationId =
        res.headers.get("x-ms-operation-id") ??
        (res.headers.get("Location") ?? "").match(/\/operations\/([^/?]+)/)?.[1];
      if (!operationId) return [];

      const retryAfterMs = parseInt(res.headers.get("Retry-After") ?? "5", 10) * 1000;

      for (let attempt = 0; attempt < 12; attempt++) {
        await new Promise((r) => setTimeout(r, retryAfterMs));
        const pollRes = await fetch(`${FABRIC_BASE}/operations/${operationId}/result`, {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (pollRes.ok) {
          const data = await pollRes.json();
          return data?.definition?.parts ?? [];
        }
        if (pollRes.status === 404) continue; // operation not done yet
      }
      return [];
    }

    return [];
  }

  try {
    const parts = await fetchParts();
    // Extract table names from "definition/tables/<TableName>.tmdl"
    return parts
      .map((p) => p.path)
      .filter((path) => path.startsWith("definition/tables/") && path.endsWith(".tmdl"))
      .map((path) =>
        path.replace("definition/tables/", "").replace(/\.tmdl$/, "")
      );
  } catch {
    return [];
  }
}

// ─── Workspace capacity check ─────────────────────────────────────────────────

export async function isWorkspacePremium(
  workspaceId: string,
  accessToken: string
): Promise<boolean> {
  try {
    const ws = await pbiGet<Workspace>(`/groups/${workspaceId}`, accessToken);
    return !!ws.isOnDedicatedCapacity;
  } catch {
    return false;
  }
}

// ─── Composite model deployment via Fabric REST API ──────────────────────────
/**
 * Deploys a composite semantic model using the Microsoft Fabric Core Items API.
 *
 * Endpoint: POST https://api.fabric.microsoft.com/v1/workspaces/{workspaceId}/items
 * Docs: https://learn.microsoft.com/en-us/rest/api/fabric/core/items/create-item
 *
 * Required scope: Item.ReadWrite.All (Power BI Service delegated permission)
 * Required role:  Contributor on the target workspace
 *
 * The API returns 202 (async LRO) for most item creations. We respect the
 * Retry-After header from the response and poll until Succeeded / Failed.
 */
export async function deployCompositeModel(
  config: CompositeModelConfig,
  _tmsl: object,               // kept for signature compatibility, not used
  accessToken: string,
  tmdlFiles: Record<string, string>
): Promise<DeployResult> {
  try {
    // Each TMDL file becomes a base64-encoded definition part
    const parts = Object.entries(tmdlFiles).map(([path, content]) => ({
      path,
      payload: Buffer.from(content, "utf-8").toString("base64"),
      payloadType: "InlineBase64",
    }));

    const createRes = await fetch(
      `${FABRIC_BASE}/workspaces/${config.targetWorkspaceId}/items`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          displayName: config.name,
          type: "SemanticModel",
          description: config.description ?? "",
          definition: { format: "TMDL", parts },
        }),
      }
    );

    // 201 — created synchronously
    if (createRes.status === 201) {
      const body = await createRes.json();
      return {
        success: true,
        modelId: body.id,
        modelName: body.displayName ?? config.name,
        xmlaEndpoint: `powerbi://api.powerbi.com/v1.0/myorg/${encodeURIComponent(config.targetWorkspaceName)}`,
      };
    }

    // 202 — long-running operation; use Retry-After + x-ms-operation-id from headers
    if (createRes.status === 202) {
      const operationId =
        createRes.headers.get("x-ms-operation-id") ??
        extractOperationId(createRes.headers.get("Location") ?? "");

      const retryAfterSec = parseInt(createRes.headers.get("Retry-After") ?? "30", 10);

      if (!operationId) {
        return {
          success: false,
          error: "Fabric API returned 202 but no x-ms-operation-id or Location header was present.",
        };
      }

      return await pollFabricOperation(operationId, config, accessToken, retryAfterSec * 1000);
    }

    // Error responses — parse the Fabric ErrorResponse body
    const errBody = await createRes.text();
    let errDetail = errBody;
    try {
      const parsed = JSON.parse(errBody);
      errDetail = parsed?.message ?? parsed?.errorCode ?? errBody;
    } catch { /* leave as raw text */ }

    const friendlyErrors: Record<number, string> = {
      401: "Unauthorized. Make sure the Azure AD app has Power BI Service → Item.ReadWrite.All permission and admin consent has been granted. Then sign out and sign back in.",
      403: "Forbidden. The signed-in user must have Contributor role on the target workspace, and the workspace must be on Fabric/Premium capacity.",
      404: `Workspace not found. Verify workspace ID "${config.targetWorkspaceId}" is correct and the account has access.`,
      429: "Rate limited by Fabric API. Wait a moment and try again.",
    };

    return {
      success: false,
      error: friendlyErrors[createRes.status] ?? `Fabric API ${createRes.status}: ${errDetail}`,
    };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}

// ─── Fabric operation polling ─────────────────────────────────────────────────

async function pollFabricOperation(
  operationId: string,
  config: CompositeModelConfig,
  accessToken: string,
  initialIntervalMs = 30_000,
  maxAttempts = 20
): Promise<DeployResult> {
  const pollUrl = `${FABRIC_BASE}/operations/${operationId}`;
  let intervalMs = initialIntervalMs;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    await sleep(intervalMs);

    const pollRes = await fetch(pollUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!pollRes.ok) {
      return {
        success: false,
        error: `Operation polling failed at attempt ${attempt}: HTTP ${pollRes.status}`,
      };
    }

    // Use Retry-After from poll response if present
    const retryAfter = pollRes.headers.get("Retry-After");
    if (retryAfter) intervalMs = parseInt(retryAfter, 10) * 1000;

    const op = await pollRes.json();
    const status: string = op.status ?? "";

    if (status === "Succeeded") {
      // Fetch the operation result to get the new model's ID
      const resultRes = await fetch(`${pollUrl}/result`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const result = resultRes.ok ? await resultRes.json() : {};

      return {
        success: true,
        modelId: result.id ?? op.resourceId,
        modelName: result.displayName ?? config.name,
        xmlaEndpoint: `powerbi://api.powerbi.com/v1.0/myorg/${encodeURIComponent(config.targetWorkspaceName)}`,
      };
    }

    if (status === "Failed") {
      const errCode = op.error?.errorCode ?? "Unknown";
      const errMsg = op.error?.message ?? "The Fabric operation failed without a message.";
      return {
        success: false,
        error: `Deployment failed [${errCode}]: ${errMsg}`,
      };
    }

    // status is "NotStarted" or "Running" — keep polling
    console.log(`[Fabric deploy] attempt ${attempt}/${maxAttempts} — status: ${status}`);
  }

  return {
    success: false,
    error: `Deployment timed out after ${maxAttempts} polling attempts (${(maxAttempts * intervalMs) / 1000}s). The operation may still be running — check the workspace in Power BI service.`,
  };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractOperationId(locationHeader: string): string {
  // Location header is usually: /v1/operations/{operationId}
  const match = locationHeader.match(/\/operations\/([^/?]+)/);
  return match ? match[1] : locationHeader;
}
