import { ComponentFixture, TestBed, waitForAsync } from "@angular/core/testing";
import { ContactUsComponent } from "./contact-us.component";
import { GoogleAnalyticsService } from "../../shared/ga-service/google-analytics.service";
import { GoogleAnalyticsServiceMock } from "../../shared/ga-service/google-analytics.service.mock";
import { provideHttpClientTesting } from "@angular/common/http/testing";
import { RouterTestingModule } from "@angular/router/testing";
import { CommonService } from "../../shared/common/common.service";
import {
  provideHttpClient,
  withInterceptorsFromDi,
} from "@angular/common/http";
import { CUSTOM_ELEMENTS_SCHEMA } from "@angular/core";
import { Clipboard } from "@angular/cdk/clipboard";

describe("ContactUsComponent", () => {
  let component: ContactUsComponent;
  let fixture: ComponentFixture<ContactUsComponent>;

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
      declarations: [ContactUsComponent],
      imports: [RouterTestingModule],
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
    fixture.detectChanges();
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });

  it("links the Home breadcrumb by route and leaves the current page unlinked", () => {
    expect(component.breadcrumbItems).toEqual([
      { label: "Home", routerLink: "/" },
      { label: "Help" },
    ]);
  });

  it("keeps the support email link", () => {
    const link = fixture.nativeElement.querySelector('a[href^="mailto:datasupport@nist.gov"]');
    expect(link?.textContent).toContain("datasupport@nist.gov");
  });

  it("copies the support email and shows a check for a moment", () => {
    jest.useFakeTimers();
    const clipboard = TestBed.inject(Clipboard);
    const copy = jest.spyOn(clipboard, "copy").mockReturnValue(true);

    component.copyEmail();
    expect(copy).toHaveBeenCalledWith("datasupport@nist.gov");
    expect(component.copied).toBe(true);

    jest.advanceTimersByTime(2000);
    expect(component.copied).toBe(false);
    jest.useRealTimers();
  });
});
