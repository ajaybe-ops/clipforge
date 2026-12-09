/**
 * Single source of truth for outbound links.
 *
 * Set `NEXT_PUBLIC_GITHUB_URL` when self-hosting so every "GitHub" button points
 * at your fork instead of the upstream repository.
 */
export const GITHUB_URL =
  process.env.NEXT_PUBLIC_GITHUB_URL?.replace(/\/+$/, "") ??
  "https://github.com/ajaybe-ops/clipforge";

export const GITHUB_ISSUES_URL = `${GITHUB_URL}/issues`;
export const GITHUB_LICENSE_URL = `${GITHUB_URL}/blob/main/LICENSE`;
export const GITHUB_API_DOCS_URL = `${GITHUB_URL}#http-api`;
export const GITHUB_CONTRIBUTING_URL = `${GITHUB_URL}/blob/main/CONTRIBUTING.md`;
export const GITHUB_PRIVACY_URL = `${GITHUB_URL}/blob/main/PRIVACY.md`;
