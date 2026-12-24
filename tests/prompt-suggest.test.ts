import { describe, it, expect } from 'vitest';
import { assembleBundle, briefSchema, buildBriefPrompt, exampleFrom, layoutOf, BRIEF_KINDS, type AiParts } from '../src/lib/prompt-suggest';

const brief = (extra: Record<string, unknown> = {}) =>
  briefSchema.parse({ about: 'Tư vấn trồng lan', audience: 'Người chơi lan', selfName: 'Vườn Lan', readerName: 'cả nhà', kind: 'ADVICE', ...extra });
const ai: AiParts = {
  role: 'Bạn viết bài cho Fanpage Vườn Lan.',
  reader: 'Người mới chơi lan.',
  voice: ['- Nói chậm rãi.', 'Tả điều nhìn thấy.'],
  image_guide: 'Orchid garden, soft light, no text, no logo',
  hashtags: ['#VuonLan', 'ChoiLan', 'Thua'],
  example: ['Mở.', 'Dẫn:', '👉 A', '👉 B', '👉 C', 'Khuyên.', 'Hỏi?', '#a #b'],
  questions: ['Tưới lan mấy ngày một lần?', ' ', 'Tưới lan mấy ngày một lần?'],
};

describe('briefSchema', () => {
  it('is strict by default and needs the four short answers', () => {
    expect(brief().strict).toBe(true);
    expect(briefSchema.safeParse({ kind: 'ADVICE' }).success).toBe(false);
    expect(briefSchema.safeParse({ ...brief(), knowledge: 'x'.repeat(5001) }).success).toBe(false);
  });
});

describe('assembleBundle', () => {
  it('copies knowledge and forbidden topics verbatim', () => {
    const knowledge = '- Lan hồ điệp: tưới khi giá thể KHÔ,\n  không tưới lên nụ.';
    const b = assembleBundle(brief({ knowledge, avoid: 'Không nói giá "sỉ".' }), ai);
    expect(b.writingPrompt).toContain(`KIẾN THỨC ĐƯỢC PHÉP DÙNG\n${knowledge}`);
    expect(b.writingPrompt).toContain('ĐIỀU KHÔNG ĐƯỢC NÓI\nKhông nói giá "sỉ".');
    expect(b.writingPrompt).toContain('Gọi người đọc là "cả nhà"');
    expect(b.writingPrompt).toContain('- Nói chậm rãi.');
  });

  it.each(BRIEF_KINDS)('%s: keeps the layout out of the writing prompt', (kind) => {
    const b = assembleBundle(brief({ kind }), ai);
    expect(b.instructions).toContain('(5) Câu hỏi kết');
    expect(b.writingPrompt).not.toMatch(/👉|\(1\)|hashtag|emoji/i);
  });

  it('without knowledge or a sample there is no example, even when the AI wrote one', () => {
    expect(assembleBundle(brief(), ai)).toMatchObject({ example: '', exampleSource: null });
    expect(assembleBundle(brief({ knowledge: 'K' }), ai)).toMatchObject({ example: ai.example.join('\n'), exampleSource: 'ai' });
    expect(assembleBundle(brief({ knowledge: 'K', sample: 'Bài của tôi' }), ai)).toMatchObject({ example: 'Bài của tôi', exampleSource: 'member' });
  });

  it('keeps two clean hashtags and distinct questions', () => {
    const b = assembleBundle(brief(), ai);
    expect(b.defaultHashtags).toEqual(['VuonLan', 'ChoiLan']);
    expect(b.questions).toEqual(['Tưới lan mấy ngày một lần?']);
  });

  it('a product post says so when the asked fact was not given', () => {
    expect(layoutOf({ kind: 'PRODUCT', strict: false })).toContain('chưa có thông tin đó');
    expect(layoutOf({ kind: 'STORY', strict: true })).not.toContain('chưa có thông tin đó');
  });

  it('stays within the writing prompt limit with the longest brief', () => {
    const long = brief({ knowledge: 'k'.repeat(5000), avoid: 'a'.repeat(1000) });
    const b = assembleBundle(long, { ...ai, role: 'r'.repeat(9000), reader: 'd'.repeat(9000), voice: Array(20).fill('v'.repeat(900)) });
    expect(b.writingPrompt.length).toBeLessThanOrEqual(10_000);
    expect(b.writingPrompt.endsWith('k'.repeat(5000))).toBe(true);
  });

  it('adds the accuracy rules only when strict', () => {
    const rule = 'Kiến thức chuyên môn: chỉ viết điều có trong ý tưởng';
    expect(assembleBundle(brief(), ai).writingPrompt).toContain(rule);
    expect(assembleBundle(brief({ strict: false }), ai).writingPrompt).not.toContain(rule);
    expect(layoutOf({ kind: 'ADVICE', strict: false })).not.toContain('hỏi người có chuyên môn');
  });
});

describe('exampleFrom', () => {
  it('drops an example that does not follow the layout: posts would copy it', () => {
    expect(exampleFrom('STORY', ['Cả bài dính một khối. Hỏi?'])).toBe('');
    expect(exampleFrom('ADVICE', ai.example.slice(0, 7))).toBe('');
    expect(exampleFrom('STORY', ['Mở.', 'Diễn biến.', 'Thay đổi.', 'Rút ra.', 'Hỏi?', '#a #b'])).toBe('Mở.\nDiễn biến.\nThay đổi.\nRút ra.\nHỏi?\n#a #b');
    expect(exampleFrom('STORY', ['Mở. 👉', 'Diễn biến.', 'Thay đổi.', 'Rút ra.', 'Hỏi?', '#a #b'])).toBe('');
    expect(exampleFrom('ADVICE', [ai.example.join('\n')])).toBe(ai.example.join('\n'));
  });
});

describe('buildBriefPrompt', () => {
  it('asks for an example only from given knowledge', () => {
    expect(buildBriefPrompt('Lan', brief()).systemInstruction).toContain('example: để danh sách rỗng');
    expect(buildBriefPrompt('Lan', brief({ knowledge: 'K' })).systemInstruction).toContain('chỉ dùng điều có trong knowledge');
    expect(buildBriefPrompt('Lan', brief({ knowledge: 'K', sample: 'S' })).systemInstruction).toContain('example: để danh sách rỗng');
  });

  it.each(BRIEF_KINDS)('%s: the example request has the layout but not the no-knowledge rules', (kind) => {
    const { systemInstruction } = buildBriefPrompt('Lan', brief({ kind, knowledge: 'K' }));
    expect(systemInstruction).toContain('(5) Câu hỏi kết');
    expect(systemInstruction).not.toMatch(/chưa có thông tin đó|không có điều nào liên quan|Không có kiến thức nào hợp/);
    if (kind === 'STORY') expect(systemInstruction).not.toContain('👉');
  });

  it('passes the brief as JSON data', () => {
    expect(JSON.parse(buildBriefPrompt('Lan', brief()).prompt)).toMatchObject({ domain: 'Lan', about: 'Tư vấn trồng lan', readerName: 'cả nhà' });
  });
});
