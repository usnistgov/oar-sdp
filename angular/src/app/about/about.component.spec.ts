import { ComponentFixture, TestBed, waitForAsync } from "@angular/core/testing";

import { AboutComponent } from "./about.component";
import { GoogleAnalyticsService } from "../shared/ga-service/google-analytics.service";
import { GoogleAnalyticsServiceMock } from "../shared/ga-service/google-analytics.service.mock";
import { CommonService } from "../shared/common/common.service";
import { RouterModule } from "@angular/router";
import { provideHttpClientTesting } from "@angular/common/http/testing";
import { RouterTestingModule } from "@angular/router/testing";
import {
  provideHttpClient,
  withInterceptorsFromDi,
} from "@angular/common/http";
import { CUSTOM_ELEMENTS_SCHEMA } from "@angular/core";
describe("AboutComponent", () => {
  let component: AboutComponent;
  let fixture: ComponentFixture<AboutComponent>;

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
      declarations: [AboutComponent],
      imports: [RouterModule, RouterTestingModule],
      providers: [
        {
          provide: GoogleAnalyticsService,
          useClass: GoogleAnalyticsServiceMock,
        },
        CommonService,
        provideHttpClient(withInterceptorsFromDi()),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(AboutComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });

  it("links the Home breadcrumb by route and leaves the current page unlinked", () => {
    expect(component.breadcrumbItems).toEqual([
      { label: "Home", routerLink: "/" },
      { label: "About" },
    ]);
  });

  it("shows the CoreTrustSeal logo linked to the certification record", () => {
    const el: HTMLElement = fixture.nativeElement;
    const logoLink = el.querySelector(".about-cts-logo") as HTMLAnchorElement;
    expect(logoLink.getAttribute("href")).toBe("https://doi.org/10.34894/ERZ3NF");
    expect(logoLink.querySelector("img")?.getAttribute("src")).toContain("core-trust-seal-logo.png");
  });

  it("shows the certification period", () => {
    expect(fixture.nativeElement.querySelector(".about-cts-facts").textContent).toContain(
      "May 20, 2025 to May 19, 2028"
    );
  });

  it("keeps the support email and the policy and help links", () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('a[href^="mailto:datasupport@nist.gov"]')).toBeTruthy();
    expect(el.querySelector('a[routerLink="/policy"]')).toBeTruthy();
    expect(el.querySelector('a[routerLink="/help"]')).toBeTruthy();
  });
});
