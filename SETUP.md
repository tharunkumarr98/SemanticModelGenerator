# Semantic Model Builder — Setup Guide

## Prerequisites
- Node.js 18+
- A Microsoft 365 / Power BI Pro or Premium account
- Access to Azure Portal to register an app

---

## 1. Azure AD App Registration

1. Go to https://portal.azure.com → **Azure Active Directory** → **App registrations** → **New registration**
2. Name: `Semantic Model Builder` (or anything)
3. Supported account types: *Accounts in this organizational directory only*
4. Redirect URI: **Web** → `http://localhost:3000/api/auth/callback/azure-ad`
5. Click **Register**

### Add API permissions

In your app → **API permissions** → **Add a permission** → **Power BI Service**:

| Permission | Type |
|---|---|
| `Dataset.ReadWrite.All` | Delegated |
| `Workspace.Read.All` | Delegated |
| `Report.ReadWrite.All` | Delegated |

Also add:
- **Microsoft Graph** → `User.Read` (Delegated)

Then click **Grant admin consent for [your tenant]**.

### Create a client secret

**Certificates & secrets** → **New client secret** → copy the value immediately.

---

## 2. Environment variables

Copy `.env.local.example` to `.env.local` and fill in:

```env
AZURE_AD_CLIENT_ID=<Application (client) ID from Azure>
AZURE_AD_CLIENT_SECRET=<Client secret value>
AZURE_AD_TENANT_ID=<Directory (tenant) ID from Azure>
NEXTAUTH_URL=http://localhost:3000
NEXTAUTH_SECRET=<run: openssl rand -base64 32>
```

---

## 3. Install and run

```bash
npm install
npm run dev
```

Open http://localhost:3000

---

## Feature matrix

| Feature | Requirement |
|---|---|
| Sign in with Microsoft | Any Power BI account |
| Browse workspaces & models | Pro or Premium |
| View model schema (tables/measures) | Pro or Premium |
| Download TMSL JSON | Pro or Premium |
| Deploy composite model via XMLA | **Premium or PPU capacity** + XMLA read/write enabled |

### Enable XMLA on a Premium workspace

Workspace settings → **Premium** → **XMLA Endpoint** → set to **Read Write**

---

## TMSL deployment (non-Premium fallback)

If your workspace is not Premium, use the **Download TMSL** button and apply the JSON via:
- **SQL Server Management Studio (SSMS)** → Connect to `powerbi://api.powerbi.com/v1.0/myorg/<WorkspaceName>` → New Query → paste TMSL
- **Power BI Desktop** → paste TMSL in Advanced Editor after connecting via XMLA
- **Azure Analysis Services PowerShell**: `Invoke-ASCmd`
