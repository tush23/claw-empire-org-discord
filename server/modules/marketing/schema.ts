import { z } from 'zod';

export const calendarSchema = z.object({
  id: z.string().uuid().optional(),
  date: z.string(),
  platform: z.enum(['x', 'reddit', 'instagram', 'linkedin', 'threads']),
  brief: z.string(),
  keywords: z.string().optional(),
  audience: z.string().optional(),
  agent_id: z.string().optional(),
  status: z.enum(['pending', 'in_progress', 'completed', 'failed']).default('pending'),
  post_url: z.string().url().optional().or(z.literal('')),
  notes: z.string().optional(),
  created_at: z.number().optional(),
  updated_at: z.number().optional(),
});

export const bulkStagingSchema = z.object({
  id: z.string().uuid().optional(),
  platform: z.enum(['x', 'reddit', 'instagram', 'linkedin', 'threads']),
  content: z.string(),
  scheduled_at: z.string().optional(),
  media_url: z.string().url().optional().or(z.literal('')),
  status: z.enum(['pending', 'imported', 'failed']).default('pending'),
  created_at: z.number().optional(),
});

export const analyticsSchema = z.object({
  id: z.string().uuid().optional(),
  timestamp: z.string(),
  platform: z.enum(['x', 'reddit', 'instagram', 'linkedin', 'threads']),
  likes: z.number().int().nonnegative().default(0),
  shares: z.number().int().nonnegative().default(0),
  comments: z.number().int().nonnegative().default(0),
  impressions: z.number().int().nonnegative().optional().default(0),
  post_id: z.string().optional(),
  created_at: z.number().optional(),
});

export const postArchiveSchema = z.object({
  id: z.string().uuid().optional(),
  timestamp: z.string(),
  agent_id: z.string(),
  task_id: z.string(),
  platform: z.enum(['x', 'reddit', 'instagram', 'linkedin', 'threads']),
  content: z.string(),
  url: z.string().url().or(z.literal('')),
  status: z.string().default('published'),
  created_at: z.number().optional(),
});

export const inboundEventSchema = z.object({
  id: z.string().uuid().optional(),
  timestamp: z.string(),
  platform: z.enum(['x', 'reddit', 'instagram', 'linkedin', 'threads']),
  type: z.enum(['dm', 'mention', 'keyword_match', 'reply']),
  author: z.string(),
  content: z.string(),
  task_id: z.string().optional(),
  created_at: z.number().optional(),
});

export const leadCrmSchema = z.object({
  id: z.string().uuid().optional(),
  timestamp: z.string(),
  platform: z.enum(['x', 'reddit', 'instagram', 'linkedin', 'threads']),
  handle: z.string(),
  content: z.string(),
  score: z.number().int().min(0).max(100).default(0),
  status: z.enum(['new', 'contacted', 'converted', 'ignored']).default('new'),
  created_at: z.number().optional(),
});

export const marketingConfigSchema = z.object({
  key: z.string(),
  value: z.string(),
  updated_at: z.number().optional(),
});
