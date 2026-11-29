/**
 * Substack and Medium articles the reader can only see part of (W6). Saving the
 * preview would look like saving the article. Only a visible paywall counts:
 * subscribers see the same page without one.
 */
const PAYWALL =
  ".paywall, .paywall-title, [data-testid='paywall'], #paywall-background-color, .meteredContent .paywall-upsell";

function isSubstackOrMedium(): boolean {
  const host = window.location.hostname.toLowerCase();
  if (/(^|\.)(substack|medium)\.com$/.test(host)) return true;
  // Both also run on the writer's own domain.
  return (
    document.querySelector("link[href*='substackcdn.com'], script[src*='substackcdn.com']") !== null ||
    document.querySelector("meta[property='al:ios:app_name'][content='Medium']") !== null
  );
}

export function isPaywalledPreview(): boolean {
  if (!isSubstackOrMedium()) return false;
  return [...document.querySelectorAll(PAYWALL)].some((element) => {
    const box = element.getBoundingClientRect();
    return box.width > 0 && box.height > 0;
  });
}
