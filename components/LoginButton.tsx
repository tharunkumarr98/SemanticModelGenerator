"use client";

import { signIn } from "next-auth/react";
import { LogIn } from "lucide-react";

export default function LoginButton() {
  return (
    <button
      onClick={() => signIn("azure-ad", { callbackUrl: "/dashboard" })}
      className="inline-flex items-center gap-2 bg-brand-600 text-white px-6 py-3 rounded-xl text-sm font-semibold hover:bg-brand-700 shadow-md hover:shadow-lg transition-all"
    >
      <LogIn className="w-4 h-4" />
      Sign in with Microsoft
    </button>
  );
}
