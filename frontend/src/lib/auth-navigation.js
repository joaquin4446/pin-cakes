export function getPostLoginDestination(user, returnTo, { testLaboratory = false } = {}) {
  if (user?.role?.toUpperCase() === "ADMIN" && returnTo === "/admin/catalogo") return returnTo;
  return testLaboratory ? "/laboratorio/solicitudes" : "/mi-cuenta";
}
