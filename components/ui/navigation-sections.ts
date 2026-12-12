/** Explicit section ownership shared by desktop and compact navigation. */
export function navigationSection(pathname: string): string {
  if (pathname === "/client") return "/client";
  if (/^\/client\/(plan|meal-plan|training|shopping-list)(\/|$)/.test(pathname))
    return "/client/plan";
  if (/^\/client\/ai-coach\/reviews(\/|$)/.test(pathname)) return "/client/ai-coach/reviews";
  if (/^\/client\/ai-coach\/settings(\/|$)/.test(pathname)) return "/client/profile";
  if (/^\/client\/ai-coach(\/|$)/.test(pathname)) return "/client/plan";
  if (/^\/client\/(check-in|check-ins)(\/|$)/.test(pathname)) return "/client/check-in";
  if (/^\/coach\/(dashboard|clients)(\/|$)/.test(pathname)) return "/coach/dashboard";
  if (/^\/coach\/messages(\/|$)/.test(pathname)) return "/coach/messages";
  if (pathname.startsWith("/coach/")) return "/coach/more";
  return pathname;
}

export function isNavigationActive(pathname: string, href: string): boolean {
  const section = navigationSection(pathname);
  return section === href || (href !== "/client" && pathname.startsWith(`${href}/`));
}
