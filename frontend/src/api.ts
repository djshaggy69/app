import { API_URL } from "./constants";

export function readableApiError(data: any) {
  const detail = data?.detail;
  if (!detail) return "Request failed";
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((item) => item?.msg || item?.message || JSON.stringify(item))
      .join(" • ");
  }
  return detail?.msg || detail?.message || JSON.stringify(detail);
}

export const apiFetch = async (path: string, options: RequestInit = {}, authToken: string | null = null) => {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: { ...headers, ...(options.headers as Record<string, string> | undefined) },
    credentials: "include",
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : {};
  if (!res.ok) throw new Error(readableApiError(data));
  return data;
};
