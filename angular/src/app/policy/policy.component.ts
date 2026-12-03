import { Component, OnInit } from "@angular/core";
import { GoogleAnalyticsService } from "../shared/ga-service/google-analytics.service";
import { MenuItem } from "primeng/api";

/**
 * Policy: the public-access policy and law the Science Data Portal and Public Data Repository
 * operate under, and the public data catalog.
 */
@Component({
  selector: "sdp-policy",
  templateUrl: "policy.component.html",
  styleUrls: ["../shared/info-page/info-page.css", "policy.component.css"],
})
export class PolicyComponent implements OnInit {
  breadcrumbItems: MenuItem[];

  constructor(public gaService: GoogleAnalyticsService) {}

  ngOnInit() {
    this.breadcrumbItems = [
      // A real router link (not a click command), so it has an href: a pointer cursor, open in new
      // tab, and a link for screen readers. The last crumb is the current page and is not a link.
      { label: "Home", routerLink: "/" },
      { label: "Policy" },
    ];
  }
}
