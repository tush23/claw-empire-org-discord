// server/connectors/x/x-types.ts

export interface XTweet {
  id: string
  text: string
  author_id: string
  created_at: string
  conversation_id?: string
}

export interface XDMEvent {
  id: string
  text: string
  sender_id: string
  created_at: string
  dm_conversation_id: string
}

export interface XMention {
  id: string
  text: string
  author_id?: string
  created_at: string
}

export interface XCreateTweetRequest {
  text: string
  reply?: { in_reply_to_tweet_id: string }
}

export interface XCreateTweetResponse {
  data: { id: string; text: string }
}

export interface XTokenResponse {
  access_token: string
  refresh_token?: string
  expires_in: number
  scope: string
  token_type: string
}
