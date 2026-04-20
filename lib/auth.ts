import { NextAuthOptions } from "next-auth";
import AzureADProvider from "next-auth/providers/azure-ad";

// Power BI delegated scopes — must be granted in Azure AD app registration.
// The Fabric REST API (api.fabric.microsoft.com) uses the same Power BI token
// for Premium/Fabric capacity workspaces, so no extra Fabric-specific scope is needed.
const POWERBI_SCOPES = [
  "https://analysis.windows.net/powerbi/api/Dataset.ReadWrite.All",
  "https://analysis.windows.net/powerbi/api/Workspace.Read.All",
  "https://analysis.windows.net/powerbi/api/Report.ReadWrite.All",
  "https://analysis.windows.net/powerbi/api/Item.ReadWrite.All",
];

const tenantId = process.env.AZURE_AD_TENANT_ID!;

export const authOptions: NextAuthOptions = {
  providers: [
    AzureADProvider({
      clientId: process.env.AZURE_AD_CLIENT_ID!,
      clientSecret: process.env.AZURE_AD_CLIENT_SECRET!,
      tenantId,
      // Explicitly set the Azure AD v2.0 endpoints so NextAuth doesn't need
      // to auto-discover them (avoids OIDC fetch failures due to bad tenant ID)
      authorization: {
        url: `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/authorize`,
        params: {
          scope: `openid profile email offline_access ${POWERBI_SCOPES.join(" ")}`,
          response_type: "code",
        },
      },
      token: {
        url: `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`,
      },
      userinfo: {
        url: "https://graph.microsoft.com/oidc/userinfo",
      },
      issuer: `https://login.microsoftonline.com/${tenantId}/v2.0`,
    }),
  ],
  callbacks: {
    async jwt({ token, account }) {
      if (account) {
        token.accessToken = account.access_token;
        token.refreshToken = account.refresh_token;
        token.expiresAt = account.expires_at;
      }
      return token;
    },
    async session({ session, token }) {
      (session as any).accessToken = token.accessToken;
      (session as any).expiresAt = token.expiresAt;
      return session;
    },
  },
  pages: {
    signIn: "/",
    error: "/auth/error",
  },
  session: {
    strategy: "jwt",
  },
  debug: process.env.NODE_ENV === "development",
};
