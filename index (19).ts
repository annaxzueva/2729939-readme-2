export interface User {
  id: string;
  email: string;
  name: string;
  avatarId?: string;
  createdAt: string;
}

export type PostContent =
  | { type: 'video'; title: string; url: string }
  | { type: 'text'; title: string; summary: string; text: string }
  | { type: 'quote'; quote: string; author: string }
  | { type: 'photo'; imageId: string }
  | { type: 'link'; url: string; description?: string };

export type Post = PostContent & {
  id: string;
  authorId: string;
  status: 'published' | 'draft';
  tags: string[];
  createdAt: string;
  publishedAt?: string;
  originalId?: string;
};

export interface Comment {
  id: string;
  postId: string;
  authorId: string;
  text: string;
  createdAt: string;
}

export interface ImageMetadata {
  id: string;
  mimeType: 'image/png' | 'image/jpeg';
  size: number;
  ownerId: string;
}

