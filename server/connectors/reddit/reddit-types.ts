// server/connectors/reddit/reddit-types.ts

export interface RedditPost {
  id: string
  name: string         // fullname: t3_id
  title: string
  selftext: string
  author: string
  subreddit: string
  url: string
  score: number
  num_comments: number
  created_utc: number
}

export interface RedditMessage {
  id: string
  name: string         // fullname: t4_id
  subject: string
  body: string
  author: string
  subreddit: string | null
  created_utc: number
}

export interface RedditTokenResponse {
  access_token: string
  token_type: string
  expires_in: number
  refresh_token: string
  scope: string
}
