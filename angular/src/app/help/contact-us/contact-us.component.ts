import { Component, OnDestroy, OnInit } from "@angular/core";
import { MenuItem } from "primeng/api";
import { Subscription } from "rxjs";
import { InfoPageService } from "../../shared/info-page/info-page.service";
import { InfoPageContent } from "../../shared/info-page/info-page-content";

/**
 * Help page (served at /help and /contactus): how to reach the support team. The text is in
 * assets/site-constants/pages/help.json so curators can change it without touching code.
 */
@Component({
  selector: "app-contact-us",
  templateUrl: "./contact-us.component.html",
  styleUrls: ["../../shared/info-page/info-page.css", "./contact-us.component.css"],
})
export class ContactUsComponent implements OnInit, OnDestroy {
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
      { label: "Help" },
    ];
    this.sub = this.pages.load("help").subscribe({
      next: (page) => (this.page = page),
      error: () => (this.failed = true),
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }
}
