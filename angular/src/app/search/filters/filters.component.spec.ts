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
import { CUSTOM_ELEMENTS_SCHEMA, NO_ERRORS_SCHEMA } from "@angular/core";

describe("FiltersComponent", () => {
  let component: FiltersComponent;
  let fixture: ComponentFixture<FiltersComponent>;
  // Provide fixture data expected by onSuccess test (subset sufficient to meet counts)
  let searchResult: any[] = [
    { keyword: ["Advanced Functional Materials","Metrology","Materials Science"], topic:[{tag:"Nanotechnology"}], contactPoint:{fn:"Michael Winchester"}, components:[{"@type":["nrdp:DataFile"]}], "@type":["nrdp:PublicDataResource"] },
  ];

  beforeEach(waitForAsync(() => {
    TestBed.overrideTemplate(FiltersComponent, "");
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
      schemas: [CUSTOM_ELEMENTS_SCHEMA, NO_ERRORS_SCHEMA],
    }).compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(FiltersComponent);
    component = fixture.componentInstance;
    component.fields = [];
    component.searchValue = "";
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });

  it("onSuccess builds facets from the backend Facets object", () => {
    const facets = {
      topics: [{ tag: "Nanotechnology", count: 5 }],
      resourceTypes: [{ type: "nrdp:PublicDataResource", count: 3 }],
      keywords: [{ keyword: "advanced functional materials" }],
    };
    component.onSuccess(searchResult, searchResult.length, facets);
    expect(component.keywords).toContain("advanced functional materials");
    expect(component.keywords.length).toBeGreaterThanOrEqual(1);
    expect(component.themesWithCount[0].label.startsWith("Nanotechnology")).toBeTruthy();
    expect(component.resourceTypesWithCount[0].label.startsWith("Public Data Resource")).toBeTruthy();
  });

  it("ignores empty resource type values when building resource types", () => {
    const facets = {
      resourceTypes: [
        { type: "", count: 0 },
        { type: "   ", count: 0 },
        { type: "CodeRepository", count: 4 },
      ],
    };
    component.onSuccess(searchResult, searchResult.length, facets);
    const emptyLabels = component.resourceTypesWithCount.filter(
      (r) => !r.data || r.data.trim() === "" || r.label.startsWith("-")
    );
    expect(emptyLabels.length).toBe(0);
    const codeRepo = component.resourceTypesWithCount.find((r) =>
      r.label.toLowerCase().includes("code repository")
    );
    expect(codeRepo).toBeTruthy();
  });

  it("collects keywords from the backend keyword facets", () => {
    const facets = {
      keywords: [{ keyword: "github" }, { keyword: "javascript" }],
    };
    component.onSuccess([], 0, facets);
    expect(component.keywords).toContain("github");
    expect(component.keywords).toContain("javascript");
  });

  it("splits semicolon-joined keyword facets into separate keywords", () => {
    component.onSuccess([], 0, { keywords: [{ keyword: "lasers; optics" }, { keyword: "optics" }] });
    expect(component.keywords).toEqual(["lasers", "optics"]);
  });

  it("shows Science Theme as Collection while still filtering by its type", () => {
    component.onSuccess([], 0, { resourceTypes: [{ type: "nrdp:ScienceTheme", count: 2 }] });
    const node = component.resourceTypesWithCount[0];
    expect(component.facetName(node)).toBe("Collection");
    expect(node.data).toBe("Science Theme");
  });

  it("narrows facet cards by every typed word, ignoring case and accents, keeping selected cards", () => {
    const topics = [
      "Information Technology", "Information Processing Systems", "Bioscience",
      "Chemistry", "Physics", "Materials", "Energy", "Fire", "Forensics", "Environment",
    ];
    component.onSuccess([], 0, { topics: topics.map((tag) => ({ tag, count: 1 })) });
    expect(component.visibleTopics.length).toBe(9);
    expect(component.showFacetSearch(component.themesWithCount)).toBe(true);

    component.setFacetQuery("topics", "INFO téch");
    expect(component.visibleTopics.map((n) => n.data)).toEqual(["Information Technology"]);

    // Beyond the collapsed first nine, and a selected card stays visible
    component.selectedThemesNode.push(component.themesWithCount[2]);
    component.setFacetQuery("topics", "environ");
    expect(component.visibleTopics.map((n) => n.data)).toEqual(["Bioscience", "Environment"]);

    component.setFacetQuery("topics", "");
    expect(component.visibleTopics.length).toBe(9);
  });

  it("filters by the selected collection id and restores it from the filter string", () => {
    const setFilterString = jest.spyOn(
      (component as any).searchService,
      "setFilterString"
    );
    component.onSuccess([], 0, {
      collections: [{ id: "ark:/88434/coll-1", title: "CHIPS-METIS", count: 7 }],
    });
    const node = component.collectionsWithCount[0];
    expect(component.facetName(node)).toBe("CHIPS\u2011METIS");
    expect(component.facetCount(node)).toBe("7");

    component.toggleFacet(node, component.selectedCollectionsNode);
    expect(setFilterString).toHaveBeenLastCalledWith("isPartOf.@id=ark:/88434/coll-1");
    expect(component.activeFilterCount).toBe(1);

    (component as any).applyFilterStringToSelections("NoFilter");
    expect(component.selectedCollectionsNode).toEqual([]);
    (component as any).applyFilterStringToSelections("isPartOf.@id=ark:/88434/coll-1");
    expect(component.selectedCollectionsNode).toEqual([node]);
  });
});
