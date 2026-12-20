import { Capacitor } from "@capacitor/core";

export const PRODUCTION_API_ORIGIN = "https://fagram.vercel.app";

export function resolveApiBaseUrl(configured: string | undefined, isNative: boolean) {
  const value = configured?.trim();
  if (value) {
    try {
      const url = new URL(value);
      if ((url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password) {
        return url.origin;
      }
    } catch {
      return isNative ? PRODUCTION_API_ORIGIN : "";
    }
  }
  return isNative ? PRODUCTION_API_ORIGIN : "";
}

export function resolveWebSocketUrl(baseUrl: string, pageOrigin: string, path: string) {
  const base = new URL(baseUrl || pageOrigin);
  const protocol = base.protocol === "https:" ? "wss:" : "ws:";
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${protocol}//${base.host}${normalizedPath}`;
}

const NATIVE_APP = Capacitor.isNativePlatform();
export const API_BASE_URL = resolveApiBaseUrl(import.meta.env.VITE_API_BASE_URL, NATIVE_APP);

export function isNativeApp() {
  return NATIVE_APP;
}

export function apiUrl(path: string) {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE_URL}${normalizedPath}`;
}

export function apiCredentials(): RequestCredentials {
  return API_BASE_URL ? "include" : "same-origin";
}

export function apiWebSocketUrl(path: string) {
  return resolveWebSocketUrl(API_BASE_URL, window.location.origin, path);
}
