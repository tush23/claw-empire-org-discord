export class XApiClient {
  private readonly baseUrl = "https://api.twitter.com/2";

  constructor(private readonly accessToken: string) {}

  private async request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const url = path.startsWith("http") ? path : `${this.baseUrl}${path}`;
    const response = await fetch(url, {
      ...options,
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        "Content-Type": "application/json",
        ...options.headers,
      },
    });

    if (!response.ok) {
      const errorBody = await response.text().catch(() => "Unknown error");
      if (response.status === 429) {
        const reset = response.headers.get("x-rate-limit-reset");
        throw new Error(`Rate limit exceeded. Reset at ${reset}: ${errorBody}`);
      }
      throw new Error(`X API error (${response.status}): ${errorBody}`);
    }

    return response.json() as Promise<T>;
  }

  /**
   * Post a tweet (text only).
   */
  async postTweet(text: string): Promise<any> {
    const result = await this.request<{ data: any }>("/tweets", {
      method: "POST",
      body: JSON.stringify({ text }),
    });
    return result.data;
  }

  /**
   * Get user timeline by user ID.
   */
  async getTimeline(userId: string, options: { max_results?: number; pagination_token?: string } = {}): Promise<any> {
    const sp = new URLSearchParams();
    if (options.max_results) sp.set("max_results", String(options.max_results));
    if (options.pagination_token) sp.set("pagination_token", options.pagination_token);
    
    const query = sp.toString();
    const path = `/users/${encodeURIComponent(userId)}/tweets${query ? "?" + query : ""}`;
    return this.request(path, { method: "GET" });
  }
}
