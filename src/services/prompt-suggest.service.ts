import { Prisma, type ContentDomain, type FormatLength } from '@prisma/client';
import { Type } from '@google/genai';
import prisma from '../utils/prisma';
import { createError } from '../middleware/error.middleware';
import { GeminiClient, GeminiError } from '../lib/clients/gemini';
import { aiPartsSchema, assembleBundle, buildBriefPrompt, type PromptBrief, type PromptBundle, type PromptSuggestion } from '../lib/prompt-suggest';
import type { GeminiCredentials } from './ai.service';

/** "AI gợi ý prompt": suggest a domain's prompt set, apply it over the domain and its default format, undo once. */

const text = { type: Type.STRING };
const texts = { type: Type.ARRAY, items: text };
const PARTS_SCHEMA = {
  type: Type.OBJECT,
  properties: { role: text, reader: text, voice: texts, image_guide: text, hashtags: texts, example: texts, questions: texts },
  required: ['role', 'reader', 'voice', 'image_guide', 'hashtags', 'example', 'questions'],
  propertyOrdering: ['role', 'reader', 'voice', 'image_guide', 'hashtags', 'example', 'questions'],
};

export async function suggestPrompt(gemini: GeminiCredentials, domainName: string, brief: PromptBrief): Promise<PromptSuggestion> {
  try {
    const parts = await new GeminiClient(gemini).generateJson({
      ...buildBriefPrompt(domainName, brief),
      responseSchema: PARTS_SCHEMA,
      validator: aiPartsSchema,
      temperature: 0.5,
    });
    return assembleBundle(brief, parts);
  } catch (e) {
    if (e instanceof GeminiError) throw createError(502, e.message);
    throw e;
  }
}

/** Name of the format a suggestion fills */
export const COMMON_FORMAT = 'Bài chung';

/** Raw stored values (null = never saved), so undo brings back exactly what was there */
interface PromptBackup {
  at: string;
  writingPrompt: string | null;
  imageGuide: string | null;
  defaultHashtags: Prisma.JsonValue;
  format: { id: string; name: string; instructions: string; example: string | null; length: FormatLength; legacyPrompt: boolean } | null;
}

const withFormats = { formats: true } as const;

/** Overwrites the default format in place: schedules and the composer's remembered choice point at its id */
export async function applyPrompt(domain: ContentDomain, bundle: PromptBundle, brief: PromptBrief) {
  return prisma.$transaction(async (tx) => {
    const formats = await tx.contentFormat.findMany({ where: { domainId: domain.id } });
    const current = formats.find((f) => f.isDefault);
    const nameFree = !formats.some((f) => f.id !== current?.id && f.name.toLowerCase() === COMMON_FORMAT.toLowerCase());
    const content = { instructions: bundle.instructions, example: bundle.example || null, length: 'MEDIUM' as const, legacyPrompt: false };
    if (current) {
      await tx.contentFormat.update({ where: { id: current.id }, data: { ...content, ...(nameFree && { name: COMMON_FORMAT }) } });
    } else {
      await tx.contentFormat.create({ data: { ...content, domainId: domain.id, name: nameFree ? COMMON_FORMAT : `${COMMON_FORMAT} (AI)`, isDefault: true } });
    }
    const backup: PromptBackup = {
      at: new Date().toISOString(),
      writingPrompt: domain.writingPrompt,
      imageGuide: domain.imageGuide,
      defaultHashtags: domain.defaultHashtags,
      format: current
        ? { id: current.id, name: current.name, instructions: current.instructions, example: current.example, length: current.length, legacyPrompt: current.legacyPrompt }
        : null,
    };
    return tx.contentDomain.update({
      where: { id: domain.id },
      data: {
        writingPrompt: bundle.writingPrompt,
        imageGuide: bundle.imageGuide,
        defaultHashtags: bundle.defaultHashtags,
        promptBrief: brief,
        promptBackup: backup as unknown as Prisma.InputJsonObject,
      },
      include: withFormats,
    });
  });
}

export async function restorePrompt(domain: ContentDomain) {
  const backup = domain.promptBackup as unknown as PromptBackup | null;
  if (!backup) throw createError(409, 'Không có bộ prompt trước để hoàn tác.');
  return prisma.$transaction(async (tx) => {
    let formatRestored = !backup.format;
    if (backup.format) {
      const { id, name, ...content } = backup.format;
      const taken = await tx.contentFormat.count({ where: { domainId: domain.id, name, id: { not: id } } });
      const { count } = await tx.contentFormat.updateMany({ where: { id, domainId: domain.id }, data: { ...content, ...(taken === 0 && { name }) } });
      formatRestored = count === 1;
    }
    const restored = await tx.contentDomain.update({
      where: { id: domain.id },
      data: {
        writingPrompt: backup.writingPrompt,
        imageGuide: backup.imageGuide,
        defaultHashtags: backup.defaultHashtags === null ? Prisma.DbNull : (backup.defaultHashtags as Prisma.InputJsonValue),
        promptBackup: Prisma.DbNull,
      },
      include: withFormats,
    });
    return { domain: restored, formatRestored };
  });
}

/** Posts already written and not published yet: they keep the text of the old prompt */
export const countWrittenPosts = (domainId: string) => prisma.post.count({ where: { domainId, status: { in: ['READY', 'SCHEDULED'] } } });
