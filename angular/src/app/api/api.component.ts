import { Component, OnDestroy, OnInit } from "@angular/core";
import { MenuItem } from "primeng/api";
import { Subscription } from "rxjs";
import { InfoPageService } from "../shared/info-page/info-page.service";
import { InfoPageContent } from "../shared/info-page/info-page-content";

/**
 * APIs for developers page: what the Data Discovery API offers and a link to it. The text is in
 * assets/site-constants/pages/api.json so curators can change it without touching code.
 */
@Component({
  selector: "sdp-api",
  templateUrl: "api.component.html",
  styleUrls: ["../shared/info-page/info-page.css", "api.component.css"],
})
export class ApiComponent implements OnInit, OnDestroy {
  breadcrumbItems: MenuItem[];
  page?: InfoPageContent;
  /** The text file could not be loaded; a short fallback message is shown. */
  failed = false;
  private sub?: Subscription;

  constructor(private pages: InfoPageService) {}

  ngOnInit() {
    this.breadcrumbItems = [
      // A real router link (not a click command), so it has an href: a pointer cursor, open in new
      // tab, and a link for screen readers. The last crumb is the current page and is not a link.
      { label: "Home", routerLink: "/" },
      { label: "API" },
    ];
    this.sub = this.pages.load("api").subscribe({
      next: (page) => (this.page = page),
      error: () => (this.failed = true),
    });
  }

  ngOnDestroy() {
    this.sub?.unsubscribe();
  }
}
