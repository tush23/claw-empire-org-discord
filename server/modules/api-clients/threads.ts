export class ThreadsApiClient {
  private readonly baseUrl = "https://graph.threads.net";

  constructor(
    private readonly accessToken: string,
    private readonly threadsUserId: string
  ) {}

  private async request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const url = path.startsWith("http") ? path : `${this.baseUrl}${path}`;
    const separator = url.includes("?") ? "&" : "?";
    const finalUrl = `${url}${separator}access_token=${this.accessToken}`;

    const response = await fetch(finalUrl, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...options.headers,
      },
    });

    if (!response.ok) {
      const errorData = (await response.json().catch(() => ({}))) as any;
      const message = errorData.error?.message || "Unknown Threads API error";
      throw new Error(`Threads API error (${response.status}): ${message}`);
    }

    return response.json() as Promise<T>;
  }

  /**
   * Publish a text thread.
   * Note: This is a 2-step process in the Threads API.
   */
  async publishThread(text: string): Promise<string> {
    // Step 1: Create thread container
    const container = await this.request<{ id: string }>(`/${this.threadsUserId}/threads`, {
      method: "POST",
      body: JSON.stringify({
        media_type: "TEXT",
        text: text,
      }),
    });

    // Step 2: Publish the container
    const result = await this.request<{ id: string }>(`/${this.threadsUserId}/threads_publish`, {
      method: "POST",
      body: JSON.stringify({
        creation_id: container.id,
      }),
    });

    return result.id;
  }

  /**
   * Get list of threads for the user.
   */
  async getThreads(fields = "id,media_product_type,media_type,media_url,permalink,text,timestamp"): Promise<any> {
    return this.request(`/${this.threadsUserId}/threads?fields=${encodeURIComponent(fields)}`, {
      method: "GET",
    });
  }
}
