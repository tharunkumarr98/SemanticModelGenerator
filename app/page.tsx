import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import LoginButton from "@/components/LoginButton";
import { Database, Layers, Zap, Shield } from "lucide-react";

export default async function Home() {
  const session = await getServerSession(authOptions);
  if (session) redirect("/dashboard");

  const features = [
    {
      icon: Database,
      title: "Browse semantic models",
      description: "Access all Power BI semantic models you have permission to across workspaces.",
      color: "text-blue-500",
      bg: "bg-blue-50",
    },
    {
      icon: Layers,
      title: "Build composite models",
      description:
        "Connect to an existing model in live/DirectQuery mode and layer in additional data sources.",
      color: "text-purple-500",
      bg: "bg-purple-50",
    },
    {
      icon: Zap,
      title: "XMLA deployment",
      description:
        "Deploy models directly to Premium workspaces via XMLA endpoint, or download TMSL JSON.",
      color: "text-amber-500",
      bg: "bg-amber-50",
    },
    {
      icon: Shield,
      title: "Secure OAuth2",
      description:
        "Authenticate with your Microsoft 365 / Azure AD credentials. No passwords stored.",
      color: "text-green-500",
      bg: "bg-green-50",
    },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-white to-blue-50 flex flex-col">
      {/* Hero */}
      <div className="flex-1 flex flex-col items-center justify-center px-4 py-16">
        <div className="text-center max-w-2xl mx-auto">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-brand-600 rounded-2xl mb-6 shadow-lg">
            <Database className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-4xl font-bold text-gray-900 mb-4 tracking-tight">
            Semantic Model Builder
          </h1>
          <p className="text-lg text-gray-500 mb-2">
            Build Power BI composite models from your browser.
          </p>
          <p className="text-sm text-gray-400 mb-10">
            Connect to existing semantic models, add new data sources, and deploy — no Desktop required.
          </p>

          <LoginButton />

          <p className="text-xs text-gray-400 mt-4">
            Requires a Microsoft 365 / Power BI Pro or Premium account.
          </p>
        </div>

        {/* Feature grid */}
        <div className="mt-16 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 max-w-5xl w-full px-4">
          {features.map((f) => {
            const Icon = f.icon;
            return (
              <div
                key={f.title}
                className="bg-white rounded-xl border border-gray-100 p-5 shadow-sm hover:shadow-md transition-shadow"
              >
                <div className={`w-9 h-9 rounded-lg ${f.bg} flex items-center justify-center mb-3`}>
                  <Icon className={`w-5 h-5 ${f.color}`} />
                </div>
                <h3 className="text-sm font-semibold text-gray-900 mb-1">{f.title}</h3>
                <p className="text-xs text-gray-500 leading-relaxed">{f.description}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Footer */}
      <footer className="text-center py-6 text-xs text-gray-400">
        Uses Power BI REST API v1.0 · Composite model deployment requires Premium / PPU capacity
      </footer>
    </div>
  );
}
