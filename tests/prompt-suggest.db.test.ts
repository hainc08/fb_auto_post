import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import '../src/config';
import prisma from '../src/utils/prisma';
import { createApp } from '../src/app';
import { GeminiClient } from '../src/lib/clients/gemini';
import { saveSettings } from '../src/lib/settings';
import { startTestServer, api } from './helpers/http';
import { cleanupTestUsers, createTestUser } from './helpers/users';

let server: Awaited<ReturnType<typeof startTestServer>>;
const brief = { about: 'Bán lan', audience: 'Người chơi lan', selfName: 'Vườn Lan', readerName: 'cả nhà', kind: 'ADVICE', knowledge: 'Tưới khi giá thể khô.' };
const bundle = { writingPrompt: 'Prompt MỚI', imageGuide: 'new style', defaultHashtags: ['Moi'], instructions: 'Bố cục MỚI', example: 'Mẫu MỚI', brief };
const parts = { role: 'Bạn viết bài cho Fanpage Vườn Lan.', reader: 'Người mới.', voice: ['Nói chậm.'], image_guide: 'orchids', hashtags: ['VuonLan', 'Lan'], example: ['Mở.', 'Dẫn:', '👉 A', '👉 B', '👉 C', 'Khuyên.', 'Hỏi?', '#a #b'], questions: ['Hỏi gì?'] };

describe.skipIf(!process.env.RUN_DB_TESTS)('AI prompt suggestion', { timeout: 90_000 }, () => {
  beforeAll(async () => {
    await cleanupTestUsers();
    server = await startTestServer(createApp());
  });
  afterAll(async () => {
    await server.close();
    await cleanupTestUsers();
    await prisma.$disconnect();
  });
  const post = (path: string, cookie: string, body?: unknown) => api(server.baseUrl, 'POST', path, { cookie, body });
  const legacyDomain = (userId: string) =>
    prisma.contentDomain.create({
      data: {
        userId,
        name: 'Lan',
        audience: 'cũ',
        formats: {
          create: [
            { name: 'Bài chuẩn', instructions: 'Prompt CŨ', isDefault: true, legacyPrompt: true, length: 'SHORT' },
            { name: 'Hỏi đáp', instructions: 'Giữ nguyên' },
          ],
        },
      },
      include: { formats: true },
    });

  it('suggests and tries without saving; no key is a clear 400', async () => {
    const { user, cookie } = await createTestUser();
    const spy = vi.spyOn(GeminiClient.prototype, 'generateJson').mockResolvedValueOnce(parts as never).mockResolvedValueOnce({ post: 'Bài thử' } as never);
    const noKey = await post('/api/domains/prompt-suggestion', cookie, { name: 'Lan', brief });
    expect(noKey.status).toBe(400);
    expect(noKey.json.code).toBe('NO_GEMINI_KEY');
    expect(spy).not.toHaveBeenCalled();

    await saveSettings(user.id, { geminiApiKey: 'fake-key-for-tests' });
    const s = await post('/api/domains/prompt-suggestion', cookie, { name: 'Lan', brief });
    expect(s.status).toBe(200);
    expect(s.json.data).toMatchObject({ exampleSource: 'ai', questions: ['Hỏi gì?'], defaultHashtags: ['VuonLan', 'Lan'] });
    expect(s.json.data.writingPrompt).toContain('Tưới khi giá thể khô.');

    const t = await post('/api/domains/prompt-trial', cookie, { ...bundle, name: 'Lan', idea: 'Tưới lan' });
    expect(t.json.data).toEqual({ post: 'Bài thử', hashtags: ['Moi'] });
    const sent = spy.mock.calls[1][0].systemInstruction;
    expect(sent).toContain('Prompt MỚI');
    expect(sent).toContain('Bố cục MỚI');
    expect(await prisma.contentDomain.count({ where: { userId: user.id } })).toBe(0);
    expect(await prisma.post.count({ where: { userId: user.id } })).toBe(0);
  });

  it('applies over the default format in place, then restores every value exactly', async () => {
    const { user, cookie } = await createTestUser();
    const before = await legacyDomain(user.id);
    const def = before.formats.find((f) => f.isDefault)!;

    const res = await post(`/api/domains/${before.id}/prompt-apply`, cookie, { ...bundle, expectedUpdatedAt: before.updatedAt.toISOString() });
    expect(res.status).toBe(200);
    expect(res.json.data.domain.promptBackup).toBeUndefined();
    expect(res.json.data.domain.promptBackupAt).toEqual(expect.any(String));
    expect(res.json.data.domain.promptBrief).toMatchObject({ about: 'Bán lan' });
    expect(await prisma.contentFormat.findUnique({ where: { id: def.id } })).toMatchObject({
      name: 'Bài chung', instructions: 'Bố cục MỚI', example: 'Mẫu MỚI', length: 'MEDIUM', legacyPrompt: false, isDefault: true,
    });
    const preview = await post(`/api/formats/${def.id}/preview`, cookie, { idea: 'x' });
    expect(preview.json.data.prompt).toContain('Prompt MỚI');
    expect(preview.json.data.prompt).not.toContain('Prompt CŨ');

    const undo = await post(`/api/domains/${before.id}/prompt-restore`, cookie);
    expect(undo.json.data.formatRestored).toBe(true);
    const after = await prisma.contentDomain.findUniqueOrThrow({ where: { id: before.id }, include: { formats: true } });
    expect(after).toMatchObject({ writingPrompt: null, imageGuide: null, defaultHashtags: null, promptBackup: null });
    const strip = (f: (typeof after.formats)[number]) => ({ ...f, updatedAt: null });
    expect(after.formats.map(strip)).toEqual(expect.arrayContaining(before.formats.map(strip)));
    expect((await post(`/api/domains/${before.id}/prompt-restore`, cookie)).status).toBe(409);
  });

  it('keeps the format name when "Bài chung" is taken; undo reports a format that is gone', async () => {
    const { user, cookie } = await createTestUser();
    const d = await legacyDomain(user.id);
    const [def, other] = [d.formats.find((f) => f.isDefault)!, d.formats.find((f) => !f.isDefault)!];
    await prisma.contentFormat.update({ where: { id: other.id }, data: { name: 'Bài chung' } });
    expect((await post(`/api/domains/${d.id}/prompt-apply`, cookie, bundle)).status).toBe(200);
    expect((await prisma.contentFormat.findUniqueOrThrow({ where: { id: def.id } })).name).toBe('Bài chuẩn');
    await prisma.contentFormat.update({ where: { id: other.id }, data: { isDefault: true } });
    await prisma.contentFormat.delete({ where: { id: def.id } });
    expect((await post(`/api/domains/${d.id}/prompt-restore`, cookie)).json.data.formatRestored).toBe(false);
  });

  it('refuses a save from a form older than the stored prompt', async () => {
    const { user, cookie } = await createTestUser();
    const d = await legacyDomain(user.id);
    const opened = d.updatedAt.toISOString();
    await post(`/api/domains/${d.id}/prompt-apply`, cookie, bundle);
    const patch = (path: string, body: unknown) => api(server.baseUrl, 'PATCH', path, { cookie, body });
    const stale = await patch(`/api/domains/${d.id}`, { writingPrompt: 'Prompt cũ từ tab cũ', expectedUpdatedAt: opened });
    expect(stale.status).toBe(409);
    expect(stale.json.code).toBe('STALE');
    const f = d.formats.find((x) => x.isDefault)!;
    expect((await patch(`/api/formats/${f.id}`, { instructions: 'cũ', expectedUpdatedAt: f.updatedAt.toISOString() })).status).toBe(409);
    expect((await post(`/api/domains/${d.id}/prompt-apply`, cookie, { ...bundle, expectedUpdatedAt: opened })).status).toBe(409);
    const now = await prisma.contentDomain.findUniqueOrThrow({ where: { id: d.id } });
    expect(now.writingPrompt).toBe('Prompt MỚI');
    expect((await patch(`/api/domains/${d.id}`, { writingPrompt: 'Sửa tiếp', expectedUpdatedAt: now.updatedAt.toISOString() })).status).toBe(200);
  });

  it('counts posts still written with the old prompt; a new domain keeps its brief', async () => {
    const { user, cookie } = await createTestUser();
    const d = await legacyDomain(user.id);
    const page = await prisma.facebookPage.create({ data: { userId: user.id, pageId: `PS_${user.id}`, pageName: 'P', pageAccessToken: 'EAAfaketokenxxxxxxxxxxxxxxxxxxxx' } });
    await prisma.post.create({ data: { userId: user.id, pageId: page.id, domainId: d.id, status: 'READY' } });
    await prisma.post.create({ data: { userId: user.id, pageId: page.id, domainId: d.id, status: 'PUBLISHED' } });
    expect((await post(`/api/domains/${d.id}/prompt-apply`, cookie, bundle)).json.data.writtenPosts).toBe(1);
    const created = await post('/api/domains', cookie, { name: 'Mới', promptBrief: brief, format: { name: 'Bài chung', instructions: 'x' } });
    expect(created.json.data.promptBrief).toMatchObject({ readerName: 'cả nhà' });
  });
});
