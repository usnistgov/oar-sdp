import { ComponentFixture, TestBed, waitForAsync } from "@angular/core/testing";
import { ContactUsComponent } from "./contact-us.component";
import { GoogleAnalyticsService } from "../../shared/ga-service/google-analytics.service";
import { GoogleAnalyticsServiceMock } from "../../shared/ga-service/google-analytics.service.mock";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { RouterTestingModule } from "@angular/router/testing";
import { CommonService } from "../../shared/common/common.service";
import {
  provideHttpClient,
  withInterceptorsFromDi,
} from "@angular/common/http";
import { CUSTOM_ELEMENTS_SCHEMA } from "@angular/core";
import { Clipboard } from "@angular/cdk/clipboard";
import { InfoHtmlDirective } from "../../shared/info-page/info-html.directive";

const HELP_JSON = {
  title: "Help",
  cards: [
    {
      title: "Comments or questions",
      icon: "envelope",
      body: ["For comments or questions, please contact the support team at", { email: "datasupport@nist.gov" }],
    },
    { title: "NIST internal data publication", icon: "building", body: ["Use the ITAC service portal."] },
  ],
  closing: ["Thank you,\nNIST Public Data Repository"],
};

describe("ContactUsComponent", () => {
  let component: ContactUsComponent;
  let fixture: ComponentFixture<ContactUsComponent>;
  let http: HttpTestingController;

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
      declarations: [ContactUsComponent],
      imports: [RouterTestingModule, InfoHtmlDirective],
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
    fixture = TestBed.createComponent(ContactUsComponent);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  const load = (body: object = HELP_JSON) => {
    http.expectOne("assets/site-constants/pages/help.json").flush(body);
    fixture.detectChanges();
  };
  const el = (): HTMLElement => fixture.nativeElement;

  it("should create", () => {
    expect(component).toBeTruthy();
  });

  it("links the Home breadcrumb by route and leaves the current page unlinked", () => {
    expect(component.breadcrumbItems).toEqual([
      { label: "Home", routerLink: "/" },
      { label: "Help" },
    ]);
  });

  it("shows the title, cards and sign-off from the text file", () => {
    load();
    expect(el().querySelector("h1")?.textContent).toBe("Help");
    const cards = Array.from(el().querySelectorAll(".info-card"));
    expect(cards.map((c) => c.querySelector("h2")?.textContent)).toEqual([
      "Comments or questions",
      "NIST internal data publication",
    ]);
    expect(cards[1].querySelector(".info-card-icon .pi")?.classList).toContain("pi-building");
    expect(el().querySelector(".help-signoff")?.innerHTML).toBe("Thank you,<br>NIST Public Data Repository");
  });

  it("keeps the support email link", () => {
    load();
    const link = el().querySelector('a[href^="mailto:datasupport@nist.gov"]');
    expect(link?.textContent).toContain("datasupport@nist.gov");
  });

  it("copies the support email and shows a check for a moment", () => {
    load();
    jest.useFakeTimers();
    const copy = jest.spyOn(TestBed.inject(Clipboard), "copy").mockReturnValue(true);
    const button = el().querySelector<HTMLElement>(".help-copy")!;

    button.click();
    expect(copy).toHaveBeenCalledWith("datasupport@nist.gov");
    expect(button.querySelector(".pi")?.classList).toContain("pi-check");
    expect(button.getAttribute("aria-label")).toBe("Email address copied");

    jest.advanceTimersByTime(2000);
    expect(button.querySelector(".pi")?.classList).toContain("pi-copy");
    jest.useRealTimers();
  });

  it("shows a short message when the text file cannot be loaded", () => {
    http.expectOne("assets/site-constants/pages/help.json").flush("", { status: 404, statusText: "Not Found" });
    fixture.detectChanges();
    expect(el().textContent).toContain("This page could not be loaded");
    expect(el().querySelector(".info-card")).toBeNull();
  });
});
