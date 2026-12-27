export interface Creator {
  id: string;
  handle: string;
  name: string;
  initials: string;
  bio: string;
  role: string;
  location: string;
  followers: number;
  following: number;
  postsCount: number;
  verified: boolean;
  avatarTone: string;
}

export interface Post {
  id: string;
  authorHandle: string;
  authorName: string;
  authorInitials: string;
  authorTone: string;
  authorVerified: boolean;
  content: string;
  topic: string;
  image?: string;
  imageAlt?: string;
  createdAt: string;
  likes: number;
  commentsCount: number;
  reposts: number;
  readTimeMinutes: number;
}

export interface Comment {
  id: string;
  postId: string;
  authorHandle: string;
  authorName: string;
  authorInitials: string;
  authorTone: string;
  body: string;
  createdAt: string;
  likes: number;
}

export interface Topic {
  slug: string;
  label: string;
  postsCount: number;
  summary: string;
}

export interface NotificationItem {
  id: string;
  kind: "like" | "reply" | "follow" | "mention";
  actorName: string;
  actorHandle: string;
  actorInitials: string;
  actorTone: string;
  message: string;
  postId?: string;
  createdAt: string;
  read: boolean;
}

export interface SessionUser {
  sub: string;
  email: string;
  name: string;
  role: string;
}

export interface ActionResult<T = void> {
  ok: boolean;
  data?: T;
  error?: string;
}
