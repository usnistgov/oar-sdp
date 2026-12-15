import DOMPurify from "dompurify";

/**
 * Text for the information pages (About, Policy, Help, API), kept in JSON files that curators edit:
 * assets/site-constants/pages/<name>.json. The page design stays in the components; this turns
 * the file into HTML for them.
 *
 *   {
 *     "title": "Help",
 *     "intro": ["Paragraphs under the title."],
 *     "cards": [
 *       {
 *         "title": "Comments or questions",
 *         "icon": "envelope",
 *         "body": [
 *           "A paragraph. It may hold <a href=\"https://example.org\">links</a> and <b>bold</b> text.",
 *           { "email": "datasupport@nist.gov" },
 *           { "list": ["First point", "Second point"] },
 *           { "buttons": [{ "text": "Open the API", "link": "/rmm" }, { "text": "More", "link": "...", "outline": true }] }
 *         ]
 *       }
 *     ],
 *     "closing": ["Text under the cards.\nA new line."]
 *   }
 *
 * Every field is optional. "icon" is a PrimeIcons name (primeng.org/icons). Some pages read extra
 * fields: About has "certification" (the CoreTrustSeal panel) and Policy has "image".
 * In text, "\n" starts a new line, and only <a href>, <b>, <strong>, <i> and <em> are kept.
 */
export interface InfoPageButton {
  text?: string;
  link?: string;
  /** White button with a blue border instead of a filled one. */
  outline?: boolean;
}

export type InfoPageBlock = string | { email: string } | { list: string[] } | { buttons: InfoPageButton[] };

export interface InfoPageFile {
  title?: string;
  intro?: InfoPageBlock[];
  cards?: { title?: string; icon?: string; body?: InfoPageBlock[] }[];
  closing?: InfoPageBlock[];
  /** Policy: the picture beside the intro. */
  image?: { src?: string; alt?: string };
  /** About: the CoreTrustSeal panel. */
  certification?: {
    eyebrow?: string;
    title?: string;
    text?: InfoPageBlock[];
    /** Where the logo and the first button point. */
    link?: string;
    logo?: string;
    logoAlt?: string;
    buttons?: InfoPageButton[];
  };
}

export interface InfoPageCard {
  title: string;
  /** PrimeIcons name without the "pi-" prefix. */
  icon: string;
  html: string;
}

/** A page ready to show: plain text for titles, and cleaned HTML for the rest. */
export interface InfoPageContent {
  title: string;
  intro: string;
  cards: InfoPageCard[];
  closing: string;
  image?: { src: string; alt: string };
  certification?: {
    eyebrow: string;
    title: string;
    html: string;
    link: string;
    logo: string;
    logoAlt: string;
    /** The buttons as HTML links, without a wrapper. */
    buttons: string;
  };
}

/** Card icon when the curator does not pick one. */
const DEFAULT_ICON = "info-circle";

/** Pages of this app. Links to these open in the same tab; every other link opens a new tab. */
const APP_ROUTES = ["", "about", "policy", "help", "contactus", "api", "search"];

/** Subject line added to email links that do not set one, so support can tell where mail came from. */
const EMAIL_SUBJECT = "SDP";

export function buildInfoPage(file: InfoPageFile): InfoPageContent {
  const cert = file?.certification;
  return {
    title: text(file?.title),
    intro: blocks(file?.intro),
    cards: (Array.isArray(file?.cards) ? file.cards : []).map((card) => ({
      title: text(card?.title),
      icon: /^[a-z0-9-]+$/.test(card?.icon || "") ? card.icon!.replace(/^pi-/, "") : DEFAULT_ICON,
      html: blocks(card?.body),
    })),
    closing: blocks(file?.closing),
    image: file?.image && url(file.image.src) ? { src: url(file.image.src), alt: text(file.image.alt) } : undefined,
    certification: cert
      ? {
          eyebrow: text(cert.eyebrow),
          title: text(cert.title),
          html: blocks(cert.text),
          link: url(cert.link),
          logo: url(cert.logo),
          logoAlt: text(cert.logoAlt),
          buttons: buttons(cert.buttons).innerHTML,
        }
      : undefined,
  };
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** A web address or a path in this app's files; anything else (for example "javascript:") is dropped. */
function url(value: unknown): string {
  const v = text(value);
  return /^(https?:\/\/|\/|assets\/|\.\/assets\/)/i.test(v) ? v : "";
}

/** Turns a list of blocks into HTML: strings are paragraphs, plus email buttons and bullet lists. */
function blocks(list: InfoPageBlock[] | undefined): string {
  if (!Array.isArray(list)) return "";
  const out = document.createElement("div");
  for (const block of list) {
    if (typeof block === "string") {
      const p = document.createElement("p");
      p.innerHTML = inline(block);
      out.append(p);
    } else if (block && typeof (block as { email: string }).email === "string") {
      out.append(emailButton((block as { email: string }).email.trim()));
    } else if (block && Array.isArray((block as { list: string[] }).list)) {
      const ul = document.createElement("ul");
      for (const item of (block as { list: string[] }).list) {
        const li = document.createElement("li");
        li.innerHTML = inline(typeof item === "string" ? item : "");
        ul.append(li);
      }
      out.append(ul);
    } else if (block && Array.isArray((block as { buttons: InfoPageButton[] }).buttons)) {
      const row = buttons((block as { buttons: InfoPageButton[] }).buttons);
      row.className = "info-buttons";
      out.append(row);
    }
  }
  fixLinks(out);
  return out.innerHTML;
}

/** Link buttons (in a div, so the caller can keep or drop the wrapper). Outside links get an icon. */
function buttons(list: InfoPageButton[] | undefined): HTMLElement {
  const row = document.createElement("div");
  for (const b of Array.isArray(list) ? list : []) {
    const href = url(b?.link);
    if (!href || !text(b?.text)) continue;
    const a = document.createElement("a");
    a.className = b.outline ? "info-button info-button-outline" : "info-button";
    a.setAttribute("href", href);
    a.append(text(b.text));
    row.append(a);
  }
  fixLinks(row);
  for (const a of Array.from(row.querySelectorAll("a[target]"))) {
    a.insertAdjacentHTML("beforeend", ' <i class="pi pi-external-link" aria-hidden="true"></i>');
  }
  return row;
}

/** One line of text with its allowed tags; anything else (scripts, styles, other tags) is removed. */
function inline(value: string): string {
  return DOMPurify.sanitize(value.trim(), {
    ALLOWED_TAGS: ["a", "b", "strong", "i", "em", "br"],
    ALLOWED_ATTR: ["href"],
  }).replace(/\n/g, "<br>");
}

/** The email address as the main button, with a copy button beside it. */
function emailButton(address: string): HTMLElement {
  const box = document.createElement("div");
  box.className = "help-email";
  box.innerHTML =
    '<a class="info-button"><i class="pi pi-envelope" aria-hidden="true"></i></a>' +
    '<button type="button" class="help-copy" aria-label="Copy email address" title="Copy email address">' +
    '<i class="pi pi-copy" aria-hidden="true"></i></button>' +
    '<span class="info-sr-only" aria-live="polite"></span>';
  const link = box.querySelector("a")!;
  link.href = "mailto:" + address;
  link.append(" " + address);
  box.querySelector("button")!.dataset["copy"] = address;
  return box;
}

/** App pages open in place; email links get a subject; everything else opens in a new tab. */
function fixLinks(root: HTMLElement) {
  for (const a of Array.from(root.querySelectorAll("a[href]"))) {
    const href = a.getAttribute("href")!;
    if (href.startsWith("mailto:")) {
      if (!href.includes("?")) a.setAttribute("href", `${href}?subject=${EMAIL_SUBJECT}`);
    } else if (href.startsWith("/") && APP_ROUTES.includes(href.slice(1).split(/[/?#]/)[0])) {
      a.setAttribute("href", "#" + href);
    } else if (!href.startsWith("#")) {
      a.setAttribute("target", "_blank");
      a.setAttribute("rel", "noopener");
    }
  }
}
