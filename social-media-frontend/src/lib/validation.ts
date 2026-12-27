import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

export type LoginValues = z.infer<typeof loginSchema>;

export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters")
    .max(80, "Name is too long"),
  email: z.string().trim().email("Enter a valid email address"),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters")
    .max(128, "Password is too long"),
});

export type RegisterValues = z.infer<typeof registerSchema>;

export const postVisibilitySchema = z.enum(["public", "followers", "private"]);

export const createPostSchema = z.object({
  title: z.string().trim().max(200, "Title is too long (max 200 characters)").optional(),
  content: z
    .string()
    .trim()
    .min(4, "Write at least a few characters")
    .max(600, "Keep posts concise (max 600 characters)"),
  topic: z.string().trim().min(1, "Choose a topic"),
  visibility: postVisibilitySchema.optional(),
});

export type CreatePostValues = z.infer<typeof createPostSchema>;

export const updatePostSchema = z.object({
  postId: z.string().min(1),
  title: z.string().trim().min(1, "Title is required").max(200, "Title is too long").optional(),
  content: z
    .string()
    .trim()
    .min(1, "Content is required")
    .max(10000, "Content is too long")
    .optional(),
  visibility: postVisibilitySchema.optional(),
});

export type UpdatePostValues = z.infer<typeof updatePostSchema>;

export const createCommentSchema = z.object({
  postId: z.string().min(1),
  body: z
    .string()
    .trim()
    .min(2, "Reply is too short")
    .max(400, "Reply must be under 400 characters"),
});

export type CreateCommentValues = z.infer<typeof createCommentSchema>;

export const settingsSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, "Display name must be at least 2 characters")
    .max(80, "Display name is too long"),
  handle: z
    .string()
    .trim()
    .regex(/^[a-z0-9_]{3,24}$/, "Use 3–24 lowercase letters, numbers, or underscores"),
  bio: z.string().trim().max(220, "Bio must be under 220 characters"),
  location: z.string().trim().max(80, "Location is too long"),
  digestEmails: z.boolean(),
  reduceMotionHint: z.boolean(),
  privateProfile: z.boolean(),
});

export type SettingsValues = z.infer<typeof settingsSchema>;
