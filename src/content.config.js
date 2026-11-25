import { defineCollection, z } from "astro:content";
import { glob } from "astro/loaders";

const optionalDate = z
  .union([z.coerce.date(), z.literal(""), z.null()])
  .optional()
  .transform((v) => (v instanceof Date && !Number.isNaN(v.getTime()) ? v : undefined));

const news = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/news" }),
  schema: z.object({
    title: z.string(),
    date: optionalDate,
    cover: z.string().optional().default(""),
    excerpt: z.string().optional().default(""),
    tags: z.array(z.string()).optional().default([]),
    published: z.boolean().default(false),
  }),
});

const team = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/team" }),
  schema: z.object({
    name: z.string(),
    role: z.string().optional().default(""),
    location: z.string().optional().default(""),
    photo: z.string().optional().default(""),
    order: z.number().default(100),
    published: z.boolean().default(false),
  }),
});

export const collections = { news, team };
