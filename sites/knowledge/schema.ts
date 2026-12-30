import { z } from 'zod';

const text = z.string().min(1);

export const lessonMeta = z.object({
  id: text, slug: text, category: text, title: text, subtitle: text,
  date: z.iso.date(), readTime: z.number().positive(),
});
export const manifestSchema = z.object({
  updated: z.iso.date(),
  categories: z.array(z.object({ name: text, color: text, icon: text })).min(1),
  lessons: z.array(lessonMeta).min(1),
}).superRefine((m, ctx) => {
  for (const key of ['id', 'slug'] as const) {
    const seen = new Set<string>();
    for (const l of m.lessons) {
      if (seen.has(l[key])) ctx.addIssue({ code: 'custom', message: `${key} ซ้ำ: ${l[key]}` });
      seen.add(l[key]);
    }
  }
});
export type Manifest = z.infer<typeof manifestSchema>;

export const lessonSchema = lessonMeta.extend({
  tldr: z.array(text).min(1),
  sections: z.array(z.object({ id: text, heading: text, blocks: z.array(z.object({ type: text })) })).min(1),
  glossary: z.array(z.object({ term: text, simpleThai: text, example: text })),
  quiz: z.array(z.object({ q: text, choices: z.array(text).min(2), answer: z.int().nonnegative(), explain: text })
    .refine(q => q.answer < q.choices.length, 'answer ต้องชี้ไปที่ตัวเลือกที่มีอยู่')),
});
export type Lesson = z.infer<typeof lessonSchema>;
