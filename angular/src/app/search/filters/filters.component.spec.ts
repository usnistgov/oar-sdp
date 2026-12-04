import { ComponentFixture, TestBed, waitForAsync } from "@angular/core/testing";
import { FiltersComponent } from "./filters.component";
import { TreeModule } from "primeng/tree";
import { AutoCompleteModule } from "primeng/autocomplete";
import { MockModule } from "../../mock.module";
import { FormsModule } from "@angular/forms";
import { provideHttpClientTesting } from "@angular/common/http/testing";
import { RouterTestingModule } from "@angular/router/testing";
import { ToastrModule } from "ngx-toastr";
import { BrowserAnimationsModule } from "@angular/platform-browser/animations";
import {
  provideHttpClient,
  withInterceptorsFromDi,
} from "@angular/common/http";
import { Subject } from "rxjs";
import { SEARCH_SERVICE } from "../../shared/search-service";

describe("FiltersComponent", () => {
  let component: FiltersComponent;
  let fixture: ComponentFixture<FiltersComponent>;
  // Provide fixture data expected by onSuccess test (subset sufficient to meet counts)
  let searchResult: any[] = [
    { keyword: ["Advanced Functional Materials","Metrology","Materials Science"], topic:[{tag:"Nanotechnology"}], contactPoint:{fn:"Michael Winchester"}, components:[{"@type":["nrdp:DataFile"]}], "@type":["nrdp:PublicDataResource"] },
  ];

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      declarations: [FiltersComponent],
      imports: [
        TreeModule,
        AutoCompleteModule,
        MockModule,
        FormsModule,
        BrowserAnimationsModule,
        RouterTestingModule,
        ToastrModule.forRoot(),
      ],
      providers: [
        provideHttpClient(withInterceptorsFromDi()),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(FiltersComponent);
    component = fixture.componentInstance;
    component.fields = [];
    component.searchValue = "";
    fixture.detectChanges();
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });

  it("onSuccess", () => {
  component.onSuccess(searchResult);
  // Basic assertions adapted to minimal fixture
  expect(component.keywords).toContain("Advanced Functional Materials");
  expect(component.keywords.length).toBeGreaterThanOrEqual(1);
  expect(component.themesWithCount[0].label.startsWith("Nanotechnology")).toBeTruthy();
  expect(component.resourceTypesWithCount[0].label.startsWith("Public Data Resource")).toBeTruthy();
  });

  describe("SI responses", () => {
    let service: any;
    const labels = (nodes: any[]) => nodes.map((n) => n.label);
    const siResponse = (filterId: string | null, topicCount: number) => ({
      ResultCount: 150,
      // The page holds 2 of the 150 matching records
      ResultData: [{ "@type": ["nrd:SRD"] }, { "@type": ["nrd:SRD"] }],
      Facets: {
        "topic.tag": [{ value: "Physics", count: topicCount }],
        "@type": [
          { value: "PublicDataResource", count: 150 },
          { value: "Dataset", count: 150 },
          { value: "SRD", count: 9 },
        ],
        "components.@type": [
          { value: "DataFile", count: 120 },
          { value: "ChecksumFile", count: 118 },
        ],
        "contactPoint.fn": [{ value: "Alexander Kramida", count: 2 }],
        keyword: [{ value: "gallium;indium", count: 3 }],
      },
      nl2filter: { fallback: filterId ? null : "llm_unavailable", filterId },
    });

    beforeEach(() => {
      service = TestBed.inject(SEARCH_SERVICE as any);
    });

    it("takes keyword counts from the /records block when the backend names a first-level topic filter", () => {
      const fetchAll = jest.spyOn(service, "fetchAllForFacetCounts");
      service.lastSearchResponse$.next({
        ResultData: searchResult,
        FacetParams: { topics: "topic.level1" },
        Facets: {
          topics: [{ tag: "Materials", count: 119 }],
          resourceTypes: [
            { type: "nrdp:PublicDataResource", count: 847 },
            { type: "dcat:Dataset", count: 668 },
            { type: "nrd:SRD", count: 60 },
            { type: "Paper", count: 15694 },
          ],
          components: [
            { type: "nrdp:DataFile", count: 505 },
            { type: "nrdp:ChecksumFile", count: 274 },
          ],
          authors: [{ name: "Alexander Kramida", count: 2 }],
          keywords: [{ keyword: "gallium;indium", count: 3 }],
        },
      });

      expect(labels(component.themesWithCount)).toEqual(["Materials-119"]);
      expect(labels(component.resourceTypesWithCount)).toEqual([
        "Public Data Resource-847",
        "SRD-60",
      ]);
      expect(labels(component.componentsWithCount)).toEqual(["Data File-505"]);
      expect(component.authors).toEqual(["Alexander Kramida"]);
      expect(component.keywords).toEqual(["gallium", "indium"]);
      expect(fetchAll).not.toHaveBeenCalled();
    });

    it("lists collections and shows Science Theme as Collection, filtering by id and type", () => {
      const filters: string[] = [];
      service.watchFilterString().subscribe((f: string) => filters.push(f));
      service.lastSearchResponse$.next({
        ResultData: searchResult,
        FacetParams: { topics: "topic.level1" },
        Facets: {
          topics: [],
          resourceTypes: [{ type: "nrda:ScienceTheme", count: 1 }],
          components: [],
          authors: [],
          keywords: [],
          collections: [
            { id: "ark:/88434/pdr0-0001", title: "Forensics Science Data", count: 31 },
          ],
        },
      });

      expect(labels(component.resourceTypesWithCount)).toEqual(["Collection-1"]);
      const collections = component.collectionsTree[0].children;
      expect(labels(collections)).toEqual(["Forensics Science Data-31"]);

      component.selectedCollectionsNode = [collections[0]];
      component.selectedResourceTypeNode = [component.resourceTypesWithCount[0]];
      component.filterResults();
      expect(filters[filters.length - 1]).toBe(
        "@type=ScienceTheme&isPartOf.@id=ark:/88434/pdr0-0001"
      );
    });

    it("keeps counting records when a keyword block comes without that filter", () => {
      const fetchAll = jest.spyOn(service, "fetchAllForFacetCounts");
      service.lastSearchResponse$.next({
        ResultData: searchResult,
        Facets: { topics: [{ tag: "Standards", count: 161 }] },
      });

      expect(fetchAll).toHaveBeenCalled();
      expect(component.themesWithCount[0].label).toBe("Nanotechnology-1");
    });

    it("takes counts from the response's Facets instead of counting records", () => {
      const fetchAll = jest.spyOn(service, "fetchAllForFacetCounts");
      service.lastSearchResponse$.next(siResponse("abc", 140));

      expect(labels(component.themesWithCount)).toEqual(["Physics-140"]);
      expect(labels(component.resourceTypesWithCount)).toEqual([
        "Public Data Resource-150",
        "SRD-9",
      ]);
      expect(labels(component.componentsWithCount)).toEqual(["Data File-120"]);
      expect(component.authors).toEqual(["Alexander Kramida"]);
      expect(component.keywords).toEqual(["gallium", "indium"]);
      expect(component.fullFacetCountsComplete).toBe(true);
      expect(fetchAll).not.toHaveBeenCalled();
    });

    it("replaces finished keyword counts when an SI response arrives", () => {
      service.lastSearchResponse$.next({ ResultData: searchResult });
      expect(component.fullFacetCountsComplete).toBe(true);
      expect(component.themesWithCount[0].label).toBe("Nanotechnology-1");

      service.lastSearchResponse$.next(siResponse("abc", 140));
      expect(labels(component.themesWithCount)).toEqual(["Physics-140"]);
    });

    it("drops a keyword count fetch that is still running when an SI response arrives", () => {
      const pending = new Subject<any>();
      jest.spyOn(service, "fetchAllForFacetCounts").mockReturnValue(pending);
      service.lastSearchResponse$.next({ ResultData: searchResult });
      service.lastSearchResponse$.next(siResponse("abc", 140));

      pending.next({ ResultData: searchResult });
      expect(labels(component.themesWithCount)).toEqual(["Physics-140"]);
    });

    it("keeps counts across pages of one interpretation and rebuilds for another result set", () => {
      service.lastSearchResponse$.next(siResponse("abc", 140));
      service.lastSearchResponse$.next(siResponse("abc", 7));
      expect(labels(component.themesWithCount)).toEqual(["Physics-140"]);

      // Full-text fallback for the same sentence is a different result set
      service.lastSearchResponse$.next(siResponse(null, 847));
      expect(labels(component.themesWithCount)).toEqual(["Physics-847"]);
    });
  });
});
