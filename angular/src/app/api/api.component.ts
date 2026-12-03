import { Component, OnInit } from "@angular/core";
import { MenuItem } from "primeng/api";
import { GoogleAnalyticsService } from "../shared/ga-service/google-analytics.service";

/**
 * APIs for developers page: what the Data Discovery API offers and a link to it.
 */
@Component({
  selector: "sdp-api",
  templateUrl: "api.component.html",
  styleUrls: ["../shared/info-page/info-page.css", "api.component.css"],
})
export class ApiComponent implements OnInit {
  breadcrumbItems: MenuItem[];

  constructor(public gaService: GoogleAnalyticsService) {}

  ngOnInit() {
    this.breadcrumbItems = [
      // A real router link (not a click command), so it has an href: a pointer cursor, open in new
      // tab, and a link for screen readers. The last crumb is the current page and is not a link.
      { label: "Home", routerLink: "/" },
      { label: "API" },
    ];
  }
}
