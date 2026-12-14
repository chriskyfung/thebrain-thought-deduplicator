import { z } from 'zod';

export const AttachmentSchema = z.object({
  id: z.string(),
  name: z.string(),
  size: z.string().optional(),
});

export const ThoughtRefSchema = z.object({
  id: z.string(),
  name: z.string(),
  cleanedUpName: z.string().optional(),
});

export const ThoughtGraphSchema = z.object({
  thought: ThoughtRefSchema,
  parents: z.array(ThoughtRefSchema),
  children: z.array(ThoughtRefSchema),
  jumps: z.array(ThoughtRefSchema),
  siblings: z.array(ThoughtRefSchema),
  attachments: z.array(AttachmentSchema),
  label: z.string().optional(),
  note: z.string().optional(),
});

export const ThoughtSchema = z.object({
  id: z.string(),
  name: z.string(),
  cleanedUpName: z.string().optional(),
  label: z.string().optional(),
  note: z.string().optional(),
  parents: z.array(ThoughtRefSchema),
  children: z.array(ThoughtRefSchema),
  jumps: z.array(ThoughtRefSchema),
  siblings: z.array(ThoughtRefSchema),
  attachments: z.array(AttachmentSchema),
});

export type AttachmentInput = z.infer<typeof AttachmentSchema>;
export type ThoughtRefInput = z.infer<typeof ThoughtRefSchema>;
export type ThoughtGraphInput = z.infer<typeof ThoughtGraphSchema>;
export type ThoughtInput = z.infer<typeof ThoughtSchema>;
