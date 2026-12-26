export const ADMIN_CATALOG_LOGIN_PATH = "/iniciar-sesion?next=%2Fadmin%2Fcatalogo";
export const ADMIN_HOME_LOGIN_PATH = "/iniciar-sesion?next=%2Fadmin";

export function getAdminCatalogAccess(status, user) {
  if (status === "loading") return "loading";
  if (status === "indeterminate") return "indeterminate";
  if (status === "anonymous" || !user) return "anonymous";
  if (status !== "authenticated") return "indeterminate";
  return user.role?.toUpperCase() === "ADMIN" ? "allowed" : "forbidden";
}
