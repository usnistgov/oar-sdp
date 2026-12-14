import { Component, OnDestroy, OnInit } from "@angular/core";
import { MenuItem } from "primeng/api";
import { Subscription } from "rxjs";
import { GoogleAnalyticsService } from "../shared/ga-service/google-analytics.service";
import { InfoPageService } from "../shared/info-page/info-page.service";
import { InfoPageContent } from "../shared/info-page/info-page-content";

/**
 * About page: what the Science Data Portal is, the repository's CoreTrustSeal certification, how to
 * cite and reuse the data, the standards it follows, and where to get help. The text is in
 * assets/site-constants/pages/about.json so curators can change it without touching code.
 */
@Component({
  selector: "sdp-about",
  templateUrl: "./about.component.html",
  styleUrls: ["../shared/info-page/info-page.css", "./about.component.css"],
})
export class AboutComponent implements OnInit, OnDestroy {
  breadcrumbItems: MenuItem[];
  page?: InfoPageContent;
  /** The text file could not be loaded; a short fallback message is shown. */
  failed = false;
  private sub?: Subscription;

  constructor(
    public gaService: GoogleAnalyticsService,
    private pages: InfoPageService,
  ) {}

  ngOnInit() {
    this.breadcrumbItems = [
      // A real router link (not a click command), so it has an href: a pointer cursor, open in new
      // tab, and a link for screen readers. The last crumb is the current page and is not a link.
      { label: "Home", routerLink: "/" },
      { label: "About" },
    ];
    this.sub = this.pages.load("about").subscribe({
      next: (page) => (this.page = page),
      error: () => (this.failed = true),
    });
  }

  ngOnDestroy() {
    this.sub?.unsubscribe();
  }
}
