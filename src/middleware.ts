import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { APP_ROUTES, isSupabaseConfigured, SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/config";

export async function middleware(request: NextRequest) {
  // Demo mode: no server-side session; the client gates access.
  if (!isSupabaseConfigured) return NextResponse.next();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const { data } = await supabase.auth.getUser();
  const path = request.nextUrl.pathname;
  const isApp = APP_ROUTES.some((r) => path === r || path.startsWith(r + "/"));
  const isAuthPage = path === "/login" || path === "/signup";
  const isVerify = path === "/verify-2fa";

  if (!data.user && isApp) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", path);
    return NextResponse.redirect(url);
  }
  if (!data.user && isVerify) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }

  // Two-factor: signed in with password only, but the account has 2FA on → ask for the code first.
  if (data.user && (isApp || isAuthPage || isVerify)) {
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    const needsCode = aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2";
    if (needsCode && !isVerify) {
      const url = request.nextUrl.clone();
      url.pathname = "/verify-2fa";
      url.search = isApp ? `?next=${encodeURIComponent(path)}` : "";
      return NextResponse.redirect(url);
    }
    if (!needsCode && isVerify) {
      const url = request.nextUrl.clone();
      url.pathname = "/dashboard";
      url.search = "";
      return NextResponse.redirect(url);
    }
  }

  if (data.user && isAuthPage) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/ai/status|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
