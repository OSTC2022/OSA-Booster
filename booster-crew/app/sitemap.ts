import type { MetadataRoute } from "next";

import { SITE_URL } from "@/lib/site-brand";

type SitemapEntry = {
  path: string;
  changeFrequency: NonNullable<MetadataRoute.Sitemap[number]["changeFrequency"]>;
  priority: number;
};

/** 검색에 노출할 공개 페이지 — 로그인·관리자·API 경로는 넣지 않는다 */
const PUBLIC_PAGES: SitemapEntry[] = [
  { path: "/", changeFrequency: "daily", priority: 1.0 },
  { path: "/lounge", changeFrequency: "daily", priority: 0.8 },
  { path: "/live", changeFrequency: "daily", priority: 0.7 },
  { path: "/ranking", changeFrequency: "daily", priority: 0.8 },
  { path: "/board", changeFrequency: "daily", priority: 0.7 },
  { path: "/shop", changeFrequency: "weekly", priority: 0.6 },
  { path: "/hall", changeFrequency: "weekly", priority: 0.5 },
  { path: "/terms", changeFrequency: "yearly", priority: 0.3 },
  { path: "/privacy", changeFrequency: "yearly", priority: 0.3 },
];

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return PUBLIC_PAGES.map((page) => ({
    url: page.path === "/" ? SITE_URL : `${SITE_URL}${page.path}`,
    lastModified,
    changeFrequency: page.changeFrequency,
    priority: page.priority,
  }));
}
