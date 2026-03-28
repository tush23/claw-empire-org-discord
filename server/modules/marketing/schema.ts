import { z } from 'zod';

export const calendarSchema = z.object({
  id: z.string().uuid().optional(),
  date: z.string(),
  platform: z.enum(['x', 'reddit', 'instagram', 'linkedin', 'threads']),
  brief: z.string(),
  keywords: z.string().nullish(),
  audience: z.string().nullish(),
  agent_id: z.string().nullish(),
  status: z.enum(['pending', 'in_progress', 'completed', 'failed']).default('pending'),
  post_url: z.string().url().nullish().or(z.literal('')).or(z.literal(null)),
  notes: z.string().nullish(),
  created_at: z.number().nullish(),
  updated_at: z.number().nullish(),
});

export const bulkStagingSchema = z.object({
  id: z.string().uuid().optional(),
  platform: z.enum(['x', 'reddit', 'instagram', 'linkedin', 'threads']),
  content: z.string(),
  scheduled_at: z.string().nullish(),
  media_url: z.string().url().nullish().or(z.literal('')).or(z.literal(null)),
  status: z.enum(['pending', 'imported', 'failed']).default('pending'),
  created_at: z.number().nullish(),
});

export const analyticsSchema = z.object({
  id: z.string().uuid().optional(),
  timestamp: z.string(),
  platform: z.enum(['x', 'reddit', 'instagram', 'linkedin', 'threads']),
  likes: z.number().int().nonnegative().default(0),
  shares: z.number().int().nonnegative().default(0),
  comments: z.number().int().nonnegative().default(0),
  impressions: z.number().int().nonnegative().nullish().default(0),
  post_id: z.string().nullish(),
  created_at: z.number().nullish(),
});

export const postArchiveSchema = z.object({
  id: z.string().uuid().optional(),
  timestamp: z.string(),
  agent_id: z.string(),
  task_id: z.string(),
  platform: z.enum(['x', 'reddit', 'instagram', 'linkedin', 'threads']),
  content: z.string(),
  url: z.string().url().or(z.literal('')).or(z.literal(null)),
  status: z.string().default('published'),
  created_at: z.number().nullish(),
});

export const inboundEventSchema = z.object({
  id: z.string().uuid().optional(),
  timestamp: z.string(),
  platform: z.enum(['x', 'reddit', 'instagram', 'linkedin', 'threads']),
  type: z.enum(['dm', 'mention', 'keyword_match', 'reply']),
  author: z.string(),
  content: z.string(),
  task_id: z.string().nullish(),
  created_at: z.number().nullish(),
});

export const leadCrmSchema = z.object({
  id: z.string().uuid().optional(),
  timestamp: z.string(),
  platform: z.enum(['x', 'reddit', 'instagram', 'linkedin', 'threads']),
  handle: z.string(),
  content: z.string(),
  score: z.number().int().min(0).max(100).default(0),
  status: z.enum(['new', 'contacted', 'converted', 'ignored']).default('new'),
  created_at: z.number().nullish(),
});

export const marketingConfigSchema = z.object({
  key: z.string(),
  value: z.string(),
  updated_at: z.number().nullish(),
});
