export { registerPostRoutes } from './routes.js';
export { ensurePostsSchema } from './schema.js';
export { PostService, type PostServiceOptions } from './service.js';
export type {
  CreatePostInput,
  DeletePostQuery,
  GetPostQuery,
  ListPostsQuery,
  PaginatedPosts,
  Post,
  PostRow,
  PostVisibility,
  UpdatePostInput,
} from './types.js';
