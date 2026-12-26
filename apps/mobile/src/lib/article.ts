export const readMinutes = (article: string) => Math.max(1, Math.round(article.trim().split(/\s+/).length / 200));
