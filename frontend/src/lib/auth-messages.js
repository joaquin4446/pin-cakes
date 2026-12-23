import { AuthApiError } from "./auth-api.js";

export function getAuthErrorMessage(error, operation = "login") {
  if (!(error instanceof AuthApiError)) {
    return "No pudimos completar la solicitud. Inténtalo de nuevo.";
  }
  if (error.status === 401) {
    return "El correo o la contraseña no son correctos.";
  }
  if (error.status === 403) {
    return operation === "logout"
      ? "No se pudo validar la solicitud de cierre. Actualiza la cuenta e inténtalo una vez más."
      : "No se pudo validar la solicitud. Recarga la página e inténtalo de nuevo.";
  }
  if (error.status === 409) {
    return "Ya existe una cuenta con ese correo. Si es tuya, inicia sesión.";
  }
  if (error.status === 422) {
    return "Revisa los datos marcados y vuelve a intentarlo.";
  }
  if (error.status === 429) {
    const retry = Number.parseInt(error.retryAfter, 10);
    const waitMessage = Number.isFinite(retry) && retry > 0
      ? ` Inténtalo de nuevo en aproximadamente ${Math.ceil(retry / 60)} min.`
      : " Inténtalo de nuevo más tarde.";
    return `Se realizaron demasiados intentos.${waitMessage}`;
  }
  if (error.status === 503) {
    return "El servicio de cuenta está temporalmente no disponible. Inténtalo más tarde.";
  }
  if (error.status) {
    return "No pudimos completar la solicitud. Inténtalo de nuevo más tarde.";
  }
  return "No pudimos conectar con el servicio de cuenta. Comprueba que FastAPI esté activo e inténtalo de nuevo.";
}
