import { request, post } from "./core";
import type { AuthMe, Org } from "../types";

export async function getMe(): Promise<AuthMe> {
  return request<AuthMe>("/api/auth/me");
}

export async function register(payload: { name: string; email: string; password: string }): Promise<{ ok: true; csrf_token: string }> {
  return post<{ ok: true; csrf_token: string }>("/api/auth/register", payload);
}

export async function login(payload: { email: string; password: string }): Promise<{ ok: true; csrf_token: string }> {
  return post<{ ok: true; csrf_token: string }>("/api/auth/login", payload);
}

export async function logout(): Promise<{ ok: true }> {
  return post<{ ok: true }>("/api/auth/logout");
}

export async function switchOrg(orgId: string): Promise<{ ok: true }> {
  return post<{ ok: true }>("/api/auth/switch-org", { orgId });
}

export async function createOrg(payload: { name: string; tagline?: string }): Promise<{ ok: true; org: Org }> {
  return post<{ ok: true; org: Org }>("/api/orgs", payload);
}

export async function hasUsers(): Promise<{ hasUsers: boolean }> {
  return request<{ hasUsers: boolean }>("/api/auth/has-users");
}
