import { ComponentFixture, TestBed, waitForAsync } from "@angular/core/testing";

import { PolicyComponent } from "./policy.component";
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
  title: "Policy",
  intro: ["Intro about the <i>NIST Plan</i>."],
  image: { src: "./assets/images/Policy_Logos_2.png", alt: "Policy Logos" },
  cards: [
    {
      title: "Public data catalog",
      icon: "database",
      body: ['The catalog is available <a href="https://www.nist.gov/sites/default/files/data.json">here</a>.'],
    },
  ],
  closing: ["This page will be updated."],
};

describe("PolicyComponent", () => {
  let component: PolicyComponent;
  let fixture: ComponentFixture<PolicyComponent>;

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
      declarations: [PolicyComponent],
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
    fixture = TestBed.createComponent(PolicyComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  const load = (body: object = PAGE_JSON) => {
    TestBed.inject(HttpTestingController).expectOne("assets/site-constants/pages/policy.json").flush(body);
    fixture.detectChanges();
  };

  it("should create", () => {
    expect(component).toBeTruthy();
  });

  it("links the Home breadcrumb by route and leaves the current page unlinked", () => {
    expect(component.breadcrumbItems).toEqual([
      { label: "Home", routerLink: "/" },
      { label: "Policy" },
    ]);
  });

  it("keeps the public data catalog link", () => {
    load();
    expect(
      fixture.nativeElement.querySelector('a[href="https://www.nist.gov/sites/default/files/data.json"]')
    ).toBeTruthy();
  });

  it("shows a short message when the text file cannot be loaded", () => {
    TestBed.inject(HttpTestingController)
      .expectOne("assets/site-constants/pages/policy.json")
      .flush("", { status: 404, statusText: "Not Found" });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain("This page could not be loaded");
  });

  it("shows the logos picture, the cards and the closing note", () => {
    load();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector("p-image")).toBeTruthy();
    expect(el.querySelector(".info-card h2")?.textContent).toBe("Public data catalog");
    expect(el.querySelector(".policy-note")?.textContent).toContain("This page will be updated.");
  });
});
