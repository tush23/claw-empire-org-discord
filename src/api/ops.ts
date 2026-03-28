import { request } from "./core";

export async function getVelocity(): Promise<{ days: Array<{ date: string; completed: number; created: number }> }> {
  return request('/api/stats/velocity');
}

export async function getBottlenecks(stuckHours = 4): Promise<{ bottlenecks: any[]; stuckHoursThreshold: number }> {
  return request(`/api/stats/bottlenecks?stuckHours=${stuckHours}`);
}
