import { ComponentFixture, TestBed, waitForAsync } from "@angular/core/testing";

import { ApiComponent } from "./api.component";
import { GoogleAnalyticsService } from "../shared/ga-service/google-analytics.service";
import { GoogleAnalyticsServiceMock } from "../shared/ga-service/google-analytics.service.mock";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { RouterTestingModule } from "@angular/router/testing";
import {
  provideHttpClient,
  withInterceptorsFromDi,
} from "@angular/common/http";
import { CUSTOM_ELEMENTS_SCHEMA } from "@angular/core";
import { InfoHtmlDirective } from "../shared/info-page/info-html.directive";

const PAGE_JSON = {
  title: "APIs for developers",
  intro: ["What the API offers.", { buttons: [{ text: "Explore Data Discovery API", link: "/rmm" }] }],
  closing: ["What the search API returns."],
};

describe("ApiComponent", () => {
  let component: ApiComponent;
  let fixture: ComponentFixture<ApiComponent>;

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
      declarations: [ApiComponent],
      imports: [RouterTestingModule, InfoHtmlDirective],
      providers: [
        {
          provide: GoogleAnalyticsService,
          useClass: GoogleAnalyticsServiceMock,
        },
        provideHttpClient(withInterceptorsFromDi()),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(ApiComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  const load = (body: object = PAGE_JSON) => {
    TestBed.inject(HttpTestingController).expectOne("assets/site-constants/pages/api.json").flush(body);
    fixture.detectChanges();
  };

  it("should create", () => {
    expect(component).toBeTruthy();
  });

  it("links the Home breadcrumb by route and leaves the current page unlinked", () => {
    expect(component.breadcrumbItems).toEqual([
      { label: "Home", routerLink: "/" },
      { label: "API" },
    ]);
  });

  it("links to the Data Discovery API in a new tab", () => {
    load();
    const link = fixture.nativeElement.querySelector('a[href="/rmm"]');
    expect(link?.textContent).toContain("Explore Data Discovery API");
    expect(link?.getAttribute("target")).toBe("_blank");
  });

  it("shows a short message when the text file cannot be loaded", () => {
    TestBed.inject(HttpTestingController)
      .expectOne("assets/site-constants/pages/api.json")
      .flush("", { status: 404, statusText: "Not Found" });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain("This page could not be loaded");
  });

  it("shows the intro and the closing paragraph in the lead style", () => {
    load();
    const leads = Array.from(fixture.nativeElement.querySelectorAll(".info-lead")) as HTMLElement[];
    expect(leads.map((p) => p.textContent)).toEqual(["What the API offers.", "What the search API returns."]);
  });
});
