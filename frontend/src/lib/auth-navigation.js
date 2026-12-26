export function getPostLoginDestination(user, returnTo, { testLaboratory = false } = {}) {
  if (user?.role?.toUpperCase() === "ADMIN" && ["/admin", "/admin/catalogo"].includes(returnTo)) return returnTo;
  if (testLaboratory) return "/laboratorio/solicitudes";
  return user?.role?.toUpperCase() === "ADMIN" ? "/admin" : "/mi-cuenta";
}
