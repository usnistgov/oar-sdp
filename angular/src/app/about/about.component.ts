import { AfterViewInit, Component, ElementRef, OnDestroy, OnInit, ViewChild } from "@angular/core";
import { GoogleAnalyticsService } from "../shared/ga-service/google-analytics.service";
import { MenuItem } from "primeng/api";

/** Below this width the CoreTrustSeal logo sits above the text at a fixed size (see the CSS). */
const PHONE_MAX_WIDTH = 640;

/**
 * About page: what the Science Data Portal is, the repository's CoreTrustSeal certification,
 * how to cite and reuse the data, the standards it follows, and where to get help.
 */
@Component({
  selector: "sdp-about",
  templateUrl: "./about.component.html",
  styleUrls: ["../shared/info-page/info-page.css", "./about.component.css"],
})
export class AboutComponent implements OnInit, AfterViewInit, OnDestroy {
  breadcrumbItems: MenuItem[];

  /** The CoreTrustSeal certification record (assessment and certificate) for the NIST PDR. */
  readonly ctsRecordUrl = "https://doi.org/10.34894/ERZ3NF";
  /** The NIST PDR entry in the re3data registry of research data repositories. */
  readonly re3dataUrl = "https://www.re3data.org/repository/r3d100013072";
  /** Certification period, from the CoreTrustSeal assessment. */
  readonly ctsPeriod = "May 20, 2025 to May 19, 2028";

  @ViewChild("ctsText") ctsText?: ElementRef<HTMLElement>;
  @ViewChild("ctsLogo") ctsLogo?: ElementRef<HTMLElement>;
  private resizeObserver?: ResizeObserver;

  constructor(public gaService: GoogleAnalyticsService) {}

  ngOnInit() {
    this.breadcrumbItems = [
      // A real router link (not a click command), so it has an href: a pointer cursor, open in new
      // tab, and a link for screen readers. The last crumb is the current page and is not a link.
      { label: "Home", routerLink: "/" },
      { label: "About" },
    ];
  }

  /**
   * Keep the CoreTrustSeal logo as tall as the text beside it (the two headings and the
   * paragraph). CSS cannot size a square to a sibling's height, so the text is measured.
   */
  ngAfterViewInit() {
    const text = this.ctsText?.nativeElement;
    const logo = this.ctsLogo?.nativeElement;
    if (!text || !logo || typeof ResizeObserver === "undefined") return;
    this.resizeObserver = new ResizeObserver(() => {
      const size = window.innerWidth <= PHONE_MAX_WIDTH ? "" : `${Math.round(text.offsetHeight)}px`;
      logo.style.width = size;
      logo.style.height = size;
    });
    this.resizeObserver.observe(text);
  }

  ngOnDestroy() {
    this.resizeObserver?.disconnect();
  }
}
