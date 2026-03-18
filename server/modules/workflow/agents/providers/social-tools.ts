import { XApiClient } from "../../../api-clients/x.ts";
import { InstagramApiClient } from "../../../api-clients/instagram.ts";
import { RedditApiClient } from "../../../api-clients/reddit.ts";
import { ThreadsApiClient } from "../../../api-clients/threads.ts";
import type { DecryptedOAuthToken } from "./types.ts";

type CreateSocialToolsDeps = {
  db: any;
  getDecryptedOAuthToken: (provider: string, accountId?: string | null) => DecryptedOAuthToken | null;
};

export function createSocialTools(deps: CreateSocialToolsDeps) {
  const { getDecryptedOAuthToken } = deps;

  async function getClient(provider: string, accountId?: string | null) {
    const token = getDecryptedOAuthToken(provider, accountId);
    if (!token || !token.accessToken) {
      throw new Error(`Social provider '${provider}' is not connected. Please connect via Settings -> OAuth.`);
    }

    if (provider === "x") return new XApiClient(token.accessToken);
    if (provider === "instagram") {
      if (!token.id) throw new Error("Instagram account ID missing from credential.");
      return new InstagramApiClient(token.accessToken, token.id);
    }
    if (provider === "reddit") {
      return new RedditApiClient(token.accessToken, "Claw-Empire/1.0");
    }
    if (provider === "threads") {
      if (!token.id) throw new Error("Threads user ID missing from credential.");
      return new ThreadsApiClient(token.accessToken, token.id);
    }

    throw new Error(`Unsupported social provider: ${provider}`);
  }

  async function post_to_social(provider: string, text: string, options: { imageUrl?: string; title?: string; subreddit?: string } = {}) {
    const client = await getClient(provider);

    if (client instanceof XApiClient) {
      return client.postTweet(text);
    }
    if (client instanceof InstagramApiClient) {
      if (!options.imageUrl) throw new Error("Instagram requires an 'imageUrl' for posts.");
      return client.publishMedia(options.imageUrl, text);
    }
    if (client instanceof RedditApiClient) {
      if (!options.subreddit) throw new Error("Reddit requires a 'subreddit' parameter.");
      if (!options.title) throw new Error("Reddit requires a 'title' for posts.");
      return client.submitPost(options.subreddit, options.title, text);
    }
    if (client instanceof ThreadsApiClient) {
      return client.publishThread(text);
    }

    throw new Error(`Post not implemented for ${provider}`);
  }

  async function read_social_feed(provider: string, options: { userId?: string; subreddit?: string; limit?: number } = {}) {
    const client = await getClient(provider);

    if (client instanceof XApiClient) {
      if (!options.userId) throw new Error("X requires a 'userId' to fetch timeline.");
      return client.getTimeline(options.userId, { max_results: options.limit });
    }
    if (client instanceof InstagramApiClient) {
      return client.getMedia();
    }
    if (client instanceof RedditApiClient) {
      if (!options.subreddit) throw new Error("Reddit requires a 'subreddit' parameter.");
      return client.getSubredditPosts(options.subreddit, { limit: options.limit });
    }
    if (client instanceof ThreadsApiClient) {
      return client.getThreads();
    }

    throw new Error(`Read feed not implemented for ${provider}`);
  }

  return {
    post_to_social,
    read_social_feed,
  };
}
