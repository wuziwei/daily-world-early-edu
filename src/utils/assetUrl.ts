/**
 * 将以 `/` 开头的 public 静态资源路径解析为兼容任意部署子路径（如 GitHub Pages）的完整 URL。
 * - 本地根路径（http://host:4173/）-> http://host:4173/models/...
 * - 子路径部署（https://user.github.io/repo/）-> https://user.github.io/repo/models/...
 */
export function resolveAssetUrl(assetPath: string): string {
  if (/^(?:https?:|data:|blob:)/i.test(assetPath)) {
    return assetPath;
  }
  const clean = assetPath.replace(/^\/+/, '');
  if (typeof document !== 'undefined' && document.baseURI) {
    return new URL(clean, document.baseURI).href;
  }
  const base = import.meta.env?.BASE_URL ?? '/';
  return `${base.endsWith('/') ? base : `${base}/`}${clean}`;
}
