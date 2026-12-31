import { auth } from "@/lib/auth/server";

export default auth.middleware({
  loginUrl: "/auth/sign-in",
  publicRoutes: [
    "/",
    "/profile",
    "/post",
    "/search",
    "/api/bootstrap",
    "/api/posts",
    "/api/stories",
    "/api/search",
    "/api/profiles",
    "/api/users/suggested",
    "/api/realtime/feed",
    "/api/realtime/stories",
    "/api/health",
  ],
});

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest.json|sw.js|icons/|images/|api/media/).*)",
  ],
};
