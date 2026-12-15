import { Directive, ElementRef, HostListener, Input, OnChanges, OnDestroy } from "@angular/core";
import { Clipboard } from "@angular/cdk/clipboard";
import { GoogleAnalyticsService } from "../ga-service/google-analytics.service";

/**
 * Shows HTML made from a page's JSON file (already cleaned by buildInfoPage) inside this element.
 *
 * Angular only applies a component's styles to elements from its own template. This copies the
 * component's style marker onto the inserted elements, so the page's existing CSS styles the
 * curators' text exactly like hand-written markup. The inserted HTML is not an Angular template, so
 * the copy buttons and link tracking are handled here too.
 */
@Directive({ selector: "[sdpInfoHtml]", standalone: true })
export class InfoHtmlDirective implements OnChanges, OnDestroy {
  @Input("sdpInfoHtml") html = "";
  /** Optional class added to each top-level paragraph, for example "info-lead" in the intro. */
  @Input() sdpInfoHtmlClass = "";

  private copiedTimers = new Map<HTMLElement, ReturnType<typeof setTimeout>>();

  constructor(
    private el: ElementRef<HTMLElement>,
    private clipboard: Clipboard,
    private ga: GoogleAnalyticsService,
  ) {}

  ngOnChanges() {
    const host = this.el.nativeElement;
    host.innerHTML = this.html || "";
    if (this.sdpInfoHtmlClass) {
      for (const p of Array.from(host.querySelectorAll(":scope > p"))) p.classList.add(...this.sdpInfoHtmlClass.split(" "));
    }
    const marker = Array.from(host.attributes).find((a) => a.name.startsWith("_ngcontent-"))?.name;
    if (marker) host.querySelectorAll("*").forEach((e) => e.setAttribute(marker, ""));
  }

  @HostListener("click", ["$event"])
  onClick(event: MouseEvent) {
    const target = event.target as HTMLElement;
    const copy = target.closest<HTMLElement>(".help-copy");
    if (copy?.dataset["copy"]) {
      this.copy(copy, copy.dataset["copy"]);
      return;
    }
    const link = target.closest<HTMLAnchorElement>("a[href]");
    if (!link) return;
    const href = link.getAttribute("href")!;
    const label = link.textContent?.trim();
    if (href.startsWith("mailto:")) {
      const card = link.closest(".info-card")?.querySelector("h2, h3")?.textContent?.trim();
      this.ga.gaTrackEvent("Email", event, card || label, href);
    } else if (link.target === "_blank") {
      this.ga.gaTrackEvent("outbound", event, label, href);
    }
  }

  /** Copies the address and shows a check on the button for a moment. */
  private copy(button: HTMLElement, address: string) {
    if (!this.clipboard.copy(address)) return;
    this.setCopied(button, true);
    clearTimeout(this.copiedTimers.get(button));
    this.copiedTimers.set(button, setTimeout(() => this.setCopied(button, false), 2000));
  }

  private setCopied(button: HTMLElement, copied: boolean) {
    const icon = button.querySelector(".pi");
    icon?.classList.toggle("pi-copy", !copied);
    icon?.classList.toggle("pi-check", copied);
    button.title = copied ? "Copied" : "Copy email address";
    button.setAttribute("aria-label", copied ? "Email address copied" : "Copy email address");
    const live = button.parentElement?.querySelector(".info-sr-only");
    if (live) live.textContent = copied ? "Email address copied" : "";
  }

  ngOnDestroy() {
    this.copiedTimers.forEach((t) => clearTimeout(t));
  }
}
