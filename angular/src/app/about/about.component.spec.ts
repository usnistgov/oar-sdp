import { ComponentFixture, TestBed, waitForAsync } from "@angular/core/testing";

import { AboutComponent } from "./about.component";
import { GoogleAnalyticsService } from "../shared/ga-service/google-analytics.service";
import { GoogleAnalyticsServiceMock } from "../shared/ga-service/google-analytics.service.mock";
import { CommonService } from "../shared/common/common.service";
import { RouterModule } from "@angular/router";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { RouterTestingModule } from "@angular/router/testing";
import {
  provideHttpClient,
  withInterceptorsFromDi,
} from "@angular/common/http";
import { CUSTOM_ELEMENTS_SCHEMA } from "@angular/core";
import { InfoHtmlDirective } from "../shared/info-page/info-html.directive";

const PAGE_JSON = {
  title: "About the Science Data Portal",
  intro: ["The <b>Science Data Portal</b> intro."],
  certification: {
    eyebrow: "Trusted repository",
    title: "CoreTrustSeal certified",
    text: ["Certified."],
    link: "https://doi.org/10.34894/ERZ3NF",
    logo: "./assets/images/core-trust-seal-logo.png",
    logoAlt: "CoreTrustSeal certified repository",
    buttons: [
      { text: "View the certification", link: "https://doi.org/10.34894/ERZ3NF" },
      { text: "Registry entry (re3data)", link: "https://www.re3data.org/repository/r3d100013072", outline: true },
    ],
  },
  cards: [
    { title: "Built on open standards", icon: "globe", body: ['See the <a href="/policy">Policy page</a> for more details.'] },
    {
      title: "Questions?",
      icon: "question-circle",
      body: ['Email <a href="mailto:datasupport@nist.gov">datasupport@nist.gov</a>. The <a href="/help">Help page</a> lists more.'],
    },
  ],
};

describe("AboutComponent", () => {
  let component: AboutComponent;
  let fixture: ComponentFixture<AboutComponent>;

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
      declarations: [AboutComponent],
      imports: [RouterModule, RouterTestingModule, InfoHtmlDirective],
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

  const load = (body: object = PAGE_JSON) => {
    TestBed.inject(HttpTestingController).expectOne("assets/site-constants/pages/about.json").flush(body);
    fixture.detectChanges();
  };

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
    load();
    const el: HTMLElement = fixture.nativeElement;
    const logoLink = el.querySelector(".about-cts-logo") as HTMLAnchorElement;
    expect(logoLink.getAttribute("href")).toBe("https://doi.org/10.34894/ERZ3NF");
    expect(logoLink.querySelector("img")?.getAttribute("src")).toContain("core-trust-seal-logo.png");
  });

  it("shows the certification text and buttons, with nothing to expand", () => {
    load();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector(".about-cts-text")?.textContent).toContain("Certified.");
    expect(el.querySelectorAll(".about-cts-links a.info-button").length).toBe(2);
    expect(el.querySelector(".about-cts details")).toBeNull();
  });

  it("keeps the support email and the policy and help links", () => {
    load();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('a[href^="mailto:datasupport@nist.gov"]')).toBeTruthy();
    expect(el.querySelector('a[href="#/policy"]')).toBeTruthy();
    expect(el.querySelector('a[href="#/help"]')).toBeTruthy();
  });

  it("shows a short message when the text file cannot be loaded", () => {
    TestBed.inject(HttpTestingController)
      .expectOne("assets/site-constants/pages/about.json")
      .flush("", { status: 404, statusText: "Not Found" });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain("This page could not be loaded");
  });

  it("shows the title, intro and cards from the text file", () => {
    load();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector("h1")?.textContent).toBe("About the Science Data Portal");
    expect(el.querySelector(".info-lead")?.innerHTML).toBe("The <b>Science Data Portal</b> intro.");
    expect(Array.from(el.querySelectorAll(".info-card h3")).map((h) => h.textContent)).toEqual([
      "Built on open standards",
      "Questions?",
    ]);
  });

  it("shows the certification buttons, the outline one last", () => {
    load();
    const buttons = Array.from(fixture.nativeElement.querySelectorAll(".about-cts-links a.info-button")) as HTMLAnchorElement[];
    expect(buttons.map((b) => b.textContent?.trim())).toEqual(["View the certification", "Registry entry (re3data)"]);
    expect(buttons[1].classList).toContain("info-button-outline");
    expect(buttons.every((b) => b.target === "_blank")).toBe(true);
  });
});
