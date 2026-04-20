/**
 * GET /api/auth/check
 * Returns a diagnostic report on the Azure AD / NextAuth configuration.
 * Open this in the browser to see exactly what's misconfigured.
 */
export async function GET() {
  const clientId = process.env.AZURE_AD_CLIENT_ID;
  const clientSecret = process.env.AZURE_AD_CLIENT_SECRET;
  const tenantId = process.env.AZURE_AD_TENANT_ID;
  const nextauthUrl = process.env.NEXTAUTH_URL;
  const nextauthSecret = process.env.NEXTAUTH_SECRET;

  // UUID regex
  const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  const checks: { name: string; ok: boolean; value?: string; hint?: string }[] = [
    {
      name: "AZURE_AD_CLIENT_ID",
      ok: !!clientId && uuidRe.test(clientId),
      value: clientId ? `${clientId.slice(0, 8)}…` : "(missing)",
      hint: clientId && !uuidRe.test(clientId)
        ? "Not a valid UUID — copy from Azure Portal → App registrations → your app → Application (client) ID"
        : undefined,
    },
    {
      name: "AZURE_AD_CLIENT_SECRET",
      ok: !!clientSecret && clientSecret.length > 10,
      value: clientSecret ? `${clientSecret.slice(0, 4)}…(${clientSecret.length} chars)` : "(missing)",
      hint: !clientSecret
        ? "Generate in Azure Portal → App registrations → your app → Certificates & secrets → New client secret"
        : undefined,
    },
    {
      name: "AZURE_AD_TENANT_ID",
      ok: !!tenantId && uuidRe.test(tenantId),
      value: tenantId ? `${tenantId.slice(0, 8)}…` : "(missing)",
      hint: tenantId && !uuidRe.test(tenantId)
        ? `"${tenantId.slice(0, 4)}..." starts with a non-hex character. Copy the exact value from Azure Portal → Azure Active Directory → Overview → Tenant ID`
        : !tenantId
        ? "Missing — copy from Azure Portal → Azure Active Directory → Overview → Tenant ID"
        : undefined,
    },
    {
      name: "NEXTAUTH_URL",
      ok: !!nextauthUrl,
      value: nextauthUrl ?? "(missing)",
      hint: !nextauthUrl ? "Set to http://localhost:3000 for local dev" : undefined,
    },
    {
      name: "NEXTAUTH_SECRET",
      ok: !!nextauthSecret && nextauthSecret !== "generate-with-openssl-rand-base64-32",
      value: nextauthSecret ? `${nextauthSecret.slice(0, 6)}…` : "(missing)",
      hint: !nextauthSecret || nextauthSecret === "generate-with-openssl-rand-base64-32"
        ? "Run: openssl rand -base64 32"
        : undefined,
    },
  ];

  // Try fetching the Azure AD OIDC discovery endpoint
  let oidcReachable = false;
  let oidcError: string | undefined;
  if (tenantId && uuidRe.test(tenantId)) {
    try {
      const r = await fetch(
        `https://login.microsoftonline.com/${tenantId}/v2.0/.well-known/openid-configuration`,
        { signal: AbortSignal.timeout(5000) }
      );
      oidcReachable = r.ok;
      if (!r.ok) oidcError = `HTTP ${r.status}`;
    } catch (e: unknown) {
      oidcError = e instanceof Error ? e.message : String(e);
    }
  }

  const allOk = checks.every((c) => c.ok) && oidcReachable;

  return Response.json({
    status: allOk ? "ok" : "issues_found",
    checks,
    oidc: {
      reachable: oidcReachable,
      error: oidcError,
      url: tenantId
        ? `https://login.microsoftonline.com/${tenantId}/v2.0/.well-known/openid-configuration`
        : null,
    },
    redirectUri: `${nextauthUrl ?? "http://localhost:3000"}/api/auth/callback/azure-ad`,
    note: "Make sure this redirect URI is registered in your Azure AD app registration.",
  });
}
