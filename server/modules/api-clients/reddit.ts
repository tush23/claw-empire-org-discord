export class RedditApiClient {
  private readonly baseUrl = "https://oauth.reddit.com";

  constructor(
    private readonly accessToken: string,
    private readonly userAgent: string
  ) {}

  private async request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const url = path.startsWith("http") ? path : `${this.baseUrl}${path}`;
    
    const response = await fetch(url, {
      ...options,
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        "User-Agent": this.userAgent,
        ...options.headers,
      },
    });

    if (!response.ok) {
      const errorBody = await response.text().catch(() => "Unknown error");
      throw new Error(`Reddit API error (${response.status}): ${errorBody}`);
    }

    const data = await response.json() as any;
    
    // Reddit sometimes returns 200 OK with errors in the JSON body
    if (data?.json?.errors && data.json.errors.length > 0) {
      const firstError = data.json.errors[0];
      throw new Error(`Reddit API error: ${firstError[0]} - ${firstError[1]}`);
    }

    return data as T;
  }

  /**
   * Submit a text post to a subreddit.
   */
  async submitPost(subreddit: string, title: string, text: string): Promise<any> {
    const params = new URLSearchParams({
      sr: subreddit,
      title: title,
      text: text,
      kind: "self",
      resubmit: "true",
    });

    return this.request("/api/submit", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params.toString(),
    });
  }

  /**
   * Get new posts from a subreddit.
   */
  async getSubredditPosts(subreddit: string, options: { limit?: number; after?: string } = {}): Promise<any> {
    const sp = new URLSearchParams();
    if (options.limit) sp.set("limit", String(options.limit));
    if (options.after) sp.set("after", options.after);
    
    const query = sp.toString();
    const path = `/r/${encodeURIComponent(subreddit)}/new${query ? "?" + query : ""}`;
    return this.request(path, { method: "GET" });
  }
}
