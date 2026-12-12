import { apiRequest } from "./client";

export interface Session { authenticated: boolean; username: string | null }
export interface Credentials { username: string; password: string }

export function getSession(): Promise<Session> {
  return apiRequest<Session>("/auth/session");
}

export function login(credentials: Credentials): Promise<Session> {
  return apiRequest<Session>("/auth/login", { method: "POST", body: JSON.stringify(credentials) });
}

export function logout(): Promise<void> {
  return apiRequest<void>("/auth/logout", { method: "POST" });
}
