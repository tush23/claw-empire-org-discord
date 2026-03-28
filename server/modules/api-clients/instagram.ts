export class InstagramApiClient {
  private readonly baseUrl = "https://graph.facebook.com/v22.0";

  constructor(
    private readonly accessToken: string,
    private readonly instagramBusinessAccountId: string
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
      const message = errorData.error?.message || "Unknown Instagram API error";
      throw new Error(`Instagram API error (${response.status}): ${message}`);
    }

    return response.json() as Promise<T>;
  }

  /**
   * Publish a photo post (Image URL required).
   * Note: This is a 2-step process in the Instagram Graph API.
   */
  async publishMedia(imageUrl: string, caption: string): Promise<string> {
    // Step 1: Create media container
    const container = await this.request<{ id: string }>(`/${this.instagramBusinessAccountId}/media`, {
      method: "POST",
      body: JSON.stringify({
        image_url: imageUrl,
        caption: caption,
      }),
    });

    // Step 2: Publish the container
    const result = await this.request<{ id: string }>(`/${this.instagramBusinessAccountId}/media_publish`, {
      method: "POST",
      body: JSON.stringify({
        creation_id: container.id,
      }),
    });

    return result.id;
  }

  /**
   * Get list of media for the user.
   */
  async getMedia(fields = "id,caption,media_type,media_url,permalink,timestamp"): Promise<any> {
    return this.request(`/${this.instagramBusinessAccountId}/media?fields=${encodeURIComponent(fields)}`, {
      method: "GET",
    });
  }
}
