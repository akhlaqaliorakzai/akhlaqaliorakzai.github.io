import { useEffect } from "react";
import { PRODUCTION_ORIGIN, type RobotsDirective } from "@/constants/seo";

export interface DocumentMetaOptions {
  title: string;
  description: string;
  robots?: RobotsDirective;
  /**
   * Site-relative path (e.g. "/start-campaign") used to build the
   * canonical URL and, when `openGraph` is also true, `og:url`. Omit for
   * any noindex/private/tokenized page — a canonical tag on a page we
   * don't want indexed would wrongly suggest it's a public destination.
   */
  canonicalPath?: string;
  /** Only for genuinely indexable pages — see each page's own usage. */
  openGraph?: boolean;
}

const MARKER = "data-seo-managed";

function upsertMeta(selectorAttr: "name" | "property", key: string, content: string) {
  let el = document.querySelector<HTMLMetaElement>(`meta[${selectorAttr}="${key}"][${MARKER}]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(selectorAttr, key);
    el.setAttribute(MARKER, "true");
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function removeMeta(selectorAttr: "name" | "property", key: string) {
  document.querySelector(`meta[${selectorAttr}="${key}"][${MARKER}]`)?.remove();
}

function upsertCanonical(href: string) {
  let el = document.querySelector<HTMLLinkElement>(`link[rel="canonical"][${MARKER}]`);
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", "canonical");
    el.setAttribute(MARKER, "true");
    document.head.appendChild(el);
  }
  el.setAttribute("href", href);
}

function removeCanonical() {
  document.querySelector(`link[rel="canonical"][${MARKER}]`)?.remove();
}

// The original Builder X/Twitter banner (1500x500 -- see
// public/brand/builder-x-banner.jpeg) is a suitable link-preview image:
// it's on-brand, legible, and within normal card-image bounds, so it's
// used here instead of omitting an image entirely.
const OG_IMAGE_PATH = "/brand/builder-x-banner.jpeg";
const OG_IMAGE_WIDTH = "1500";
const OG_IMAGE_HEIGHT = "500";

const OG_PROPERTIES = ["og:title", "og:description", "og:type", "og:url", "og:image", "og:image:width", "og:image:height"];
const TWITTER_NAMES = ["twitter:card", "twitter:title", "twitter:description", "twitter:image"];

function removeOpenGraph() {
  for (const property of OG_PROPERTIES) removeMeta("property", property);
  for (const name of TWITTER_NAMES) removeMeta("name", name);
}

/**
 * Sets document title + meta description/robots/canonical (+ Open Graph /
 * Twitter card tags for indexable pages) for the currently mounted route.
 * Every managed tag is marked with `data-seo-managed` so each navigation
 * updates the same tags in place instead of appending duplicates — the
 * one exception is `<title>`, which is always a document singleton and
 * needs no such marker.
 *
 * No dependency was added for this — react-helmet-async and similar
 * aren't installed, and CLAUDE.md's conventions call for using the
 * existing stack, so this is a small imperative `useEffect` instead of a
 * head-management library.
 */
export function useDocumentMeta({
  title,
  description,
  robots = "index, follow",
  canonicalPath,
  openGraph = false,
}: DocumentMetaOptions) {
  useEffect(() => {
    document.title = title;
    upsertMeta("name", "description", description);
    upsertMeta("name", "robots", robots);

    if (!canonicalPath) {
      removeCanonical();
      removeOpenGraph();
      return;
    }

    const canonicalUrl = `${PRODUCTION_ORIGIN}${canonicalPath}`;
    upsertCanonical(canonicalUrl);

    if (!openGraph) {
      removeOpenGraph();
      return;
    }

    const imageUrl = `${PRODUCTION_ORIGIN}${OG_IMAGE_PATH}`;

    upsertMeta("property", "og:title", title);
    upsertMeta("property", "og:description", description);
    upsertMeta("property", "og:type", "website");
    upsertMeta("property", "og:url", canonicalUrl);
    upsertMeta("property", "og:image", imageUrl);
    upsertMeta("property", "og:image:width", OG_IMAGE_WIDTH);
    upsertMeta("property", "og:image:height", OG_IMAGE_HEIGHT);
    upsertMeta("name", "twitter:card", "summary_large_image");
    upsertMeta("name", "twitter:title", title);
    upsertMeta("name", "twitter:description", description);
    upsertMeta("name", "twitter:image", imageUrl);
  }, [title, description, robots, canonicalPath, openGraph]);
}
