import { Component, OnDestroy, OnInit } from "@angular/core";
import { Clipboard } from "@angular/cdk/clipboard";
import { MenuItem } from "primeng/api";
import { GoogleAnalyticsService } from "../../shared/ga-service/google-analytics.service";

/**
 * Help page (served at /help and /contactus): how to reach the support team.
 */
@Component({
  selector: "app-contact-us",
  templateUrl: "./contact-us.component.html",
  styleUrls: ["../../shared/info-page/info-page.css", "./contact-us.component.css"],
})
export class ContactUsComponent implements OnInit, OnDestroy {
  readonly supportEmail = "datasupport@nist.gov";
  breadcrumbItems: MenuItem[];
  /** True for a moment after the email address is copied, to swap the icon to a check. */
  copied = false;
  private copiedTimer?: ReturnType<typeof setTimeout>;

  constructor(
    public gaService: GoogleAnalyticsService,
    private clipboard: Clipboard,
  ) {}

  ngOnInit() {
    this.breadcrumbItems = [
      // A real router link (not a click command), so it has an href: a pointer cursor, open in new
      // tab, and a link for screen readers. The last crumb is the current page and is not a link.
      { label: "Home", routerLink: "/" },
      { label: "Help" },
    ];
  }

  copyEmail(): void {
    if (!this.clipboard.copy(this.supportEmail)) return;
    this.copied = true;
    clearTimeout(this.copiedTimer);
    this.copiedTimer = setTimeout(() => (this.copied = false), 2000);
  }

  ngOnDestroy(): void {
    clearTimeout(this.copiedTimer);
  }
}
