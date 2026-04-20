"use client";

import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { AlertTriangle, ExternalLink, ClipboardList } from "lucide-react";

const ERROR_MESSAGES: Record<string, { title: string; detail: string; fix: string }> = {
  OAuthSignin: {
    title: "Could not start sign-in",
    detail:
      "NextAuth failed to construct the Azure AD authorization URL. This almost always means the Tenant ID in .env.local is wrong.",
    fix: "Check your Tenant ID — it must be a valid UUID (hex characters only, no leading letters like 'y'). Run /api/auth/check for a full diagnostic.",
  },
  OAuthCallback: {
    title: "Sign-in callback failed",
    detail: "Azure AD returned an error during the callback.",
    fix: "Make sure the redirect URI http://localhost:3000/api/auth/callback/azure-ad is registered in your Azure AD app.",
  },
  OAuthCreateAccount: {
    title: "Could not create account",
    detail: "NextAuth could not create a session from the Azure AD profile.",
    fix: "Check that the NEXTAUTH_SECRET is set and valid.",
  },
  AccessDenied: {
    title: "Access denied",
    detail: "You denied the permission request, or admin consent is required.",
    fix: "Grant admin consent in Azure Portal → App registrations → your app → API permissions → Grant admin consent.",
  },
  Configuration: {
    title: "Server configuration error",
    detail: "A required environment variable is missing or invalid.",
    fix: "Check all values in .env.local. Run /api/auth/check to see exactly which value is wrong.",
  },
  Default: {
    title: "Authentication error",
    detail: "An unexpected error occurred during sign-in.",
    fix: "Check the terminal / Next.js dev server output for the full error. Enable debug: true in lib/auth.ts for more detail.",
  },
};

export default function AuthErrorPage() {
  const params = useSearchParams();
  const code = params.get("error") ?? "Default";
  const info = ERROR_MESSAGES[code] ?? ERROR_MESSAGES.Default;

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-8 max-w-lg w-full mx-4">
        <div className="flex justify-center mb-4">
          <div className="w-12 h-12 bg-red-50 rounded-xl flex items-center justify-center">
            <AlertTriangle className="w-6 h-6 text-red-500" />
          </div>
        </div>

        <h1 className="text-lg font-bold text-gray-900 text-center mb-1">{info.title}</h1>
        <p className="text-xs text-gray-400 text-center mb-4">
          Error code: <code className="bg-gray-100 px-1 rounded">{code}</code>
        </p>

        <div className="bg-red-50 border border-red-100 rounded-xl p-4 mb-4">
          <p className="text-sm text-red-700 mb-2">{info.detail}</p>
          <p className="text-xs text-red-600 font-medium">{info.fix}</p>
        </div>

        <div className="space-y-2 mb-6">
          <a
            href="/api/auth/check"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 w-full justify-center border border-blue-200 text-blue-700 bg-blue-50 px-4 py-2.5 rounded-xl text-sm font-medium hover:bg-blue-100 transition-colors"
          >
            <ClipboardList className="w-4 h-4" />
            Run configuration diagnostic
          </a>
          <Link
            href="/"
            className="flex items-center justify-center w-full bg-brand-600 text-white px-4 py-2.5 rounded-xl text-sm font-medium hover:bg-brand-700 transition-colors"
          >
            Try sign-in again
          </Link>
        </div>

        <details className="border border-gray-100 rounded-xl overflow-hidden">
          <summary className="px-4 py-3 text-xs text-gray-500 cursor-pointer hover:bg-gray-50 font-medium">
            Azure AD setup checklist
          </summary>
          <div className="px-4 py-3 text-xs text-gray-600 space-y-2 bg-gray-50 border-t border-gray-100">
            <p className="font-semibold text-gray-700">In Azure Portal:</p>
            <ol className="list-decimal list-inside space-y-1.5">
              <li>App registrations → your app → copy <strong>Application (client) ID</strong> → <code>AZURE_AD_CLIENT_ID</code></li>
              <li>Azure Active Directory → Overview → copy <strong>Tenant ID</strong> (must be a valid UUID, e.g. <code>a1b2c3d4-...</code>) → <code>AZURE_AD_TENANT_ID</code></li>
              <li>App → Certificates &amp; secrets → New client secret → copy value → <code>AZURE_AD_CLIENT_SECRET</code></li>
              <li>
                App → Authentication → Add redirect URI:
                <code className="block mt-1 bg-white border border-gray-200 rounded px-2 py-1 break-all">
                  http://localhost:3000/api/auth/callback/azure-ad
                </code>
              </li>
              <li>App → API permissions → Add delegated permissions for <strong>Power BI Service</strong>: Dataset.ReadWrite.All, Workspace.Read.All, Report.ReadWrite.All → Grant admin consent</li>
            </ol>
          </div>
        </details>
      </div>
    </div>
  );
}
