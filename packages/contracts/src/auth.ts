import { z } from 'zod';

export const emailSchema = z.string().trim().toLowerCase().max(254).email('请输入有效的邮箱地址');
export const passwordSchema = z
  .string()
  .min(12, '密码至少需要 12 个字符')
  .max(128, '密码最多 128 个字符');
export const siteRoleSchema = z.enum(['admin', 'user']);
export const workspaceRoleSchema = z.enum(['owner', 'admin', 'member']);

export const loginRequestSchema = z
  .object({
    email: emailSchema,
    // Existing credentials must never be silently trimmed or normalized.
    password: z.string().min(1, '请输入密码').max(128),
  })
  .strict();

export const createAccountRequestSchema = z
  .object({
    email: emailSchema,
    displayName: z.string().trim().min(1, '请输入姓名').max(80, '姓名最多 80 个字符'),
    password: passwordSchema,
    siteRole: siteRoleSchema.default('user'),
  })
  .strict();

export const userSummarySchema = z.object({
  id: z.uuid(),
  email: emailSchema,
  displayName: z.string(),
  siteRole: siteRoleSchema,
});

export const sessionResponseSchema = z.object({
  user: userSummarySchema,
  csrfToken: z.string().regex(/^[a-f0-9]{64}$/),
  expiresAt: z.iso.datetime(),
});

export const workspaceSummarySchema = z.object({
  id: z.uuid(),
  name: z.string(),
  role: workspaceRoleSchema,
});
export const workspaceListSchema = z.array(workspaceSummarySchema);
export const renameWorkspaceRequestSchema = z
  .object({ name: z.string().trim().min(1).max(80) })
  .strict();
export const accountListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(100000).default(1),
});
export const accountListResponseSchema = z.object({
  items: z.array(userSummarySchema.extend({ createdAt: z.iso.datetime() })),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
});

export type LoginRequest = z.infer<typeof loginRequestSchema>;
export type CreateAccountRequest = z.infer<typeof createAccountRequestSchema>;
export type UserSummary = z.infer<typeof userSummarySchema>;
export type SessionResponse = z.infer<typeof sessionResponseSchema>;
export type WorkspaceSummary = z.infer<typeof workspaceSummarySchema>;
export type SiteRole = z.infer<typeof siteRoleSchema>;
export type WorkspaceRole = z.infer<typeof workspaceRoleSchema>;
