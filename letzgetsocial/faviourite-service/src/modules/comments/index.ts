export { registerCommentRoutes } from './routes.js';
export { ensureCommentsSchema } from './schema.js';
export { CommentService, type CommentServiceOptions } from './service.js';
export type {
  Comment,
  CommentRow,
  CreateCommentInput,
  DeleteCommentQuery,
  ListCommentsQuery,
  PaginatedComments,
  UpdateCommentInput,
} from './types.js';
