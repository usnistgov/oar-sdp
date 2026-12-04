import { ComponentFixture, TestBed, waitForAsync } from "@angular/core/testing";
import { SearchPanelComponent } from "./search-panel.component";
import { RouterTestingModule } from "@angular/router/testing";
import { provideHttpClientTesting } from "@angular/common/http/testing";
import { AutoCompleteModule } from "primeng/autocomplete";
import { OverlayPanelModule } from "primeng/overlaypanel";
import { MockModule } from "../mock.module";
import { FormsModule } from "@angular/forms";
import { BrowserAnimationsModule } from "@angular/platform-browser/animations";
import { ToastrModule } from "ngx-toastr";
import {
  provideHttpClient,
  withInterceptorsFromDi,
} from "@angular/common/http";
import { CUSTOM_ELEMENTS_SCHEMA } from "@angular/core";
import { By } from "@angular/platform-browser";
import { SearchTipsComponent } from "./search-tips/search-tips.component";

global.fetch = jest.fn(() =>
  Promise.resolve({
    ok: true,
    status: 200,
    json: () => Promise.resolve({ data: [] }),
    headers: new Headers(),
    redirected: false,
    statusText: "OK",
    type: "basic",
    url: "",
    clone: jest.fn(),
    body: null,
    bodyUsed: false,
    arrayBuffer: jest.fn(),
    blob: jest.fn(),
    formData: jest.fn(),
    text: () => Promise.resolve("term\r\n"),
  })
);

describe("SearchPanelComponent", () => {
  let component: SearchPanelComponent;
  let fixture: ComponentFixture<SearchPanelComponent>;

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
      declarations: [SearchPanelComponent],
      imports: [
        RouterTestingModule,
        AutoCompleteModule,
        FormsModule,
        MockModule,
        BrowserAnimationsModule,
        OverlayPanelModule,
        SearchTipsComponent,
        ToastrModule.forRoot(),
      ],
      providers: [
        provideHttpClient(withInterceptorsFromDi()),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(SearchPanelComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });

  describe("SI search mode", () => {
    afterEach(() => component.searchQueryService.setAiMode(false));

    afterEach(() => component.searchQueryService.setResultsAiMode(false));

    it("is off by default and toggles the glow class and the SI tips", () => {
      component.homePage = true;
      fixture.detectChanges();
      const group = fixture.nativeElement.querySelector(".search-input-group");
      const tips = () =>
        fixture.debugElement.query(By.directive(SearchTipsComponent))
          .componentInstance as SearchTipsComponent;
      expect(component.aiMode).toBe(false);
      expect(group.classList).not.toContain("search-input-group--ai");
      expect(tips().mode).toBe("keyword");

      component.toggleAiMode();
      fixture.detectChanges();
      expect(group.classList).toContain("search-input-group--ai");
      expect(tips().mode).toBe("si");
      // The home page has no results, so no SI status line
      expect(fixture.nativeElement.querySelector(".si-row")).toBeNull();
    });

    it("has no separate info button next to the search bar", () => {
      expect(
        fixture.nativeElement.querySelector(".search-input-group .pi-info-circle")
      ).toBeNull();
    });

    describe("results page line", () => {
      const row = () => fixture.nativeElement.querySelector(".si-row");
      const show = (info: any) => {
        component.aiNlInfo = info;
        fixture.detectChanges();
      };

      beforeEach(() => {
        component.homePage = false;
        component.searchQueryService.setResultsAiMode(true);
        component.searchQueryService.setAiMode(true);
        fixture.detectChanges();
      });

      it("shows SI reading the sentence, then what it understood", () => {
        show({ pending: true });
        expect(row().textContent).toContain("Reading your request");

        show({
          fallback: null,
          interpretation: [{ label: "Topic", value: "gallium" }],
        });
        expect(row().textContent).toContain("Understood as");
        expect(row().querySelector(".si-chip").textContent).toContain("gallium");
      });

      it("explains fallbacks and searches that ran as keywords", () => {
        show({ fallback: "rate_limited", interpretation: [] });
        expect(row().textContent).toContain("SI search is busy right now");

        show({ keywordSyntax: true });
        expect(row().textContent).toContain("ran as a keyword search");
      });

      it("says how to apply a switch that disagrees with the results", () => {
        component.toggleAiMode();
        fixture.detectChanges();
        expect(row().textContent).toContain(
          "Turned off. Press Enter to search these words as keywords"
        );

        component.searchQueryService.setResultsAiMode(false);
        fixture.detectChanges();
        expect(row()).toBeNull();

        component.toggleAiMode();
        fixture.detectChanges();
        expect(row().textContent).toContain("Turned on. Press Enter to ask this in plain English");
      });
    });

    it("exposes the switch state for assistive tech", () => {
      const btn = fixture.nativeElement.querySelector(".search-addon--ai");
      expect(btn.getAttribute("aria-checked")).toBe("false");
      btn.click();
      fixture.detectChanges();
      expect(btn.getAttribute("aria-checked")).toBe("true");
    });

    it("uses natural language placeholders and skips keyword suggestions", () => {
      component.toggleAiMode();
      expect(component.currentPlaceholders).toBe(component.aiPlaceHolderText);
      component.parsed_data = [["gallium"]];
      component.parsed_data_headers = ["term"];
      component.filterTaxonomies({ query: "gal" });
      expect(component.suggestedTaxonomyList).toEqual([]);
      expect(component.shouldShowEmptyMessage()).toBe(false);
    });
  });
});
