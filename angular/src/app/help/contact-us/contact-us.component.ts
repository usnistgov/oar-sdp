import { Component, OnInit } from "@angular/core";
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
export class ContactUsComponent implements OnInit {
  breadcrumbItems: MenuItem[];

  constructor(public gaService: GoogleAnalyticsService) {}

  ngOnInit() {
    this.breadcrumbItems = [
      // A real router link (not a click command), so it has an href: a pointer cursor, open in new
      // tab, and a link for screen readers. The last crumb is the current page and is not a link.
      { label: "Home", routerLink: "/" },
      { label: "Contact Us" },
    ];
  }
}
