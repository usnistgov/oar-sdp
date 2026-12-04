import { TestBed } from "@angular/core/testing";

import { RealSearchService } from "./search-service.service.real";
import {
  HttpTestingController,
  provideHttpClientTesting,
} from "@angular/common/http/testing";
import { RouterTestingModule } from "@angular/router/testing";
import { RouterModule, Router } from "@angular/router";
import { Location } from "@angular/common";
import {
  provideHttpClient,
  withInterceptorsFromDi,
} from "@angular/common/http";
import { of } from "rxjs";
import { AppConfig } from "../config-service/config.service";
import { SearchQueryService } from "../search-query/search-query.service";
import { SDPQuery } from "../search-query/query";

describe("SearchService", () => {
  let service: RealSearchService;
  let httpMock: HttpTestingController;
  let aiMode: boolean;

  const RMMAPI = "http://rmm/";
  const NL_URL = RMMAPI + "search/nl";

  const freeTextQuery = (text: string): SDPQuery => {
    const query = new SDPQuery();
    query.freeText = text;
    return query;
  };

  beforeEach(() => {
    aiMode = false;
    TestBed.configureTestingModule({
      imports: [RouterModule, RouterTestingModule],
      providers: [
        Location,
        provideHttpClient(withInterceptorsFromDi()),
        provideHttpClientTesting(),
        { provide: AppConfig, useValue: { getConfig: () => of({ RMMAPI }) } },
        // One flag for both: the switch and the mode of the results page agree here
        {
          provide: SearchQueryService,
          useValue: { getAiMode: () => aiMode, getResultsAiMode: () => aiMode },
        },
      ],
    });
    service = TestBed.inject(RealSearchService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it("should be created", () => {
    expect(service).toBeTruthy();
  });

  it("sends SI searches as POST with the typed sentence and a size of at most 100", () => {
    aiMode = true;
    const results: any[] = [];
    service
      .searchPhrase(
        freeTextQuery("datasets about entropy"),
        "",
        null,
        2,
        500,
        "annotated:desc" // default sort must not force the keyword path
      )
      .subscribe((resp) => results.push(resp));

    const req = httpMock.expectOne(NL_URL);
    expect(req.request.method).toBe("POST");
    expect(req.request.body).toEqual({
      query: "datasets about entropy",
      page: 2,
      size: 100,
    });

    req.flush({ ResultCount: 1, ResultData: [{ title: "a" }] });
    expect(results.length).toBe(1);
    expect(results[0].ResultCount).toBe(1);
  });

  it("keeps using the normal GET search when SI mode is off", () => {
    const results: any[] = [];
    service
      .searchPhrase(freeTextQuery("entropy"), "", null, 1, 10)
      .subscribe((resp) => results.push(resp));

    const req = httpMock.expectOne(
      (r) => r.method === "GET" && r.url.startsWith(RMMAPI + "records?")
    );
    expect(req.request.url).toContain("searchphrase=entropy");
    expect(req.request.url).toContain("page=1");
    expect(req.request.url).toContain("size=10");
    expect(req.request.url).toContain("include=");
    expect(req.request.url).toContain("exclude=_id");

    req.flush({ ResultCount: 0, ResultData: [] });
    expect(results.length).toBe(1);
  });

  it("publishes nl2filter from the SI response and clears it on normal searches", () => {
    aiMode = true;
    const infos: any[] = [];
    service.watchNlSearchInfo().subscribe((info) => infos.push(info));

    service
      .searchPhrase(freeTextQuery("entropy"), "", null, 1, 10)
      .subscribe();
    httpMock.expectOne(NL_URL).flush({
      ResultCount: 1,
      ResultData: [{}],
      nl2filter: {
        fallback: null,
        interpretation: [{ label: "Topic", value: "entropy" }],
      },
    });

    expect(infos[infos.length - 1]).toEqual({
      fallback: null,
      interpretation: [{ label: "Topic", value: "entropy" }],
    });

    aiMode = false;
    service
      .searchPhrase(freeTextQuery("entropy"), "", null, 1, 10)
      .subscribe();
    httpMock
      .expectOne((r) => r.method === "GET")
      .flush({ ResultCount: 0, ResultData: [] });
    expect(infos[infos.length - 1]).toBeNull();
  });

  it("falls back to the normal GET search when the SI POST fails", () => {
    aiMode = true;
    const results: any[] = [];
    const errors: any[] = [];
    service.searchPhrase(freeTextQuery("entropy"), "", null, 1, 10).subscribe(
      (resp) => results.push(resp),
      (err) => errors.push(err)
    );

    httpMock
      .expectOne(NL_URL)
      .error(new ProgressEvent("error"), { status: 0 });

    const req = httpMock.expectOne(
      (r) => r.method === "GET" && r.url.startsWith(RMMAPI + "records?")
    );
    expect(req.request.url).toContain("searchphrase=entropy");
    req.flush({ ResultCount: 3, ResultData: [{}, {}, {}] });

    expect(errors.length).toBe(0);
    expect(results.length).toBe(1);
    expect(results[0].ResultCount).toBe(3);
  });

  it("reports when SI is reading the sentence and when an SI search ran as keywords", () => {
    aiMode = true;
    const infos: any[] = [];
    service.watchNlSearchInfo().subscribe((info) => infos.push(info));

    service.searchPhrase(freeTextQuery("entropy"), "", null, 1, 10).subscribe();
    expect(infos[infos.length - 1]).toEqual({ pending: true });
    httpMock.expectOne(NL_URL).error(new ProgressEvent("error"), { status: 0 });
    expect(infos[infos.length - 1]).toEqual({ fallback: "llm_unavailable" });
    httpMock.expectOne((r) => r.method === "GET").flush({ ResultCount: 0, ResultData: [] });

    const fieldQuery = new SDPQuery();
    fieldQuery.queryRows = [
      { fieldValue: "keyword", fieldText: "steel", operator: "AND" } as any,
    ];
    service.searchPhrase(fieldQuery, "", null, 1, 10).subscribe();
    expect(infos[infos.length - 1]).toEqual({ keywordSyntax: true });
    httpMock.expectOne((r) => r.method === "GET").flush({ ResultCount: 0, ResultData: [] });
  });

  it("ignores SI responses that are not for the latest request", () => {
    aiMode = true;
    const second: any[] = [];
    const infos: any[] = [];
    const responses: any[] = [];
    service.watchNlSearchInfo().subscribe((info) => infos.push(info));
    service.watchSearchResponse().subscribe((resp) => responses.push(resp));

    // The caller (results component) unsubscribes superseded searches,
    // which cancels their HTTP request outright.
    const firstSub = service
      .searchPhrase(freeTextQuery("first"), "", null, 1, 10)
      .subscribe();
    firstSub.unsubscribe();
    service
      .searchPhrase(freeTextQuery("second"), "", null, 1, 10)
      .subscribe((resp) => second.push(resp));

    const reqs = httpMock.match(NL_URL);
    expect(reqs.length).toBe(2);
    expect(reqs[0].cancelled).toBe(true);

    // Even if a stale response did arrive late, it must not overwrite the
    // shared streams that drive the banner and the facet panel.
    const anyService: any = service;
    anyService.nlRequestSeq++; // a newer request has started
    reqs[1].flush({
      ResultCount: 1,
      ResultData: [{}],
      nl2filter: { fallback: null, interpretation: [{ label: "A", value: "1" }] },
    });
    expect(second.length).toBe(1); // direct subscriber still gets its data
    expect(infos[infos.length - 1]).toEqual({ pending: true });
    expect(responses[responses.length - 1]).toBeNull();

    anyService.nlRequestSeq--; // back to "this is the latest request"
    service
      .searchPhrase(freeTextQuery("third"), "", null, 1, 10)
      .subscribe();
    httpMock.expectOne(NL_URL).flush({
      ResultCount: 2,
      ResultData: [{}, {}],
      nl2filter: { fallback: null, interpretation: [{ label: "B", value: "2" }] },
    });
    expect(infos[infos.length - 1]).toEqual({
      fallback: null,
      interpretation: [{ label: "B", value: "2" }],
    });
    expect(responses[responses.length - 1].ResultCount).toBe(2);
  });

  it("maps facet filters and sort onto the refine parameter", () => {
    aiMode = true;
    service
      .searchPhrase(
        freeTextQuery("entropy"),
        "",
        null,
        1,
        10,
        "title:asc",
        "topic.tag=Materials,Physics&@type=SRD"
      )
      .subscribe();

    const req = httpMock.expectOne(NL_URL);
    expect(req.request.body.refine).toEqual({
      facets: { "topic.tag": ["Materials", "Physics"], "@type": ["SRD"] },
      sort: "title",
    });
    req.flush({ ResultCount: 0, ResultData: [] });
  });

  it("omits refine for the default sort and the NoFilter filter", () => {
    aiMode = true;
    service
      .searchPhrase(
        freeTextQuery("entropy"),
        "",
        null,
        1,
        10,
        "annotated:desc",
        "NoFilter"
      )
      .subscribe();

    const req = httpMock.expectOne(NL_URL);
    expect(req.request.body.refine).toBeUndefined();
    req.flush({ ResultCount: 0, ResultData: [] });
  });

  it("falls back to the keyword search for filters the SI endpoint cannot refine", () => {
    aiMode = true;
    service
      .searchPhrase(
        freeTextQuery("entropy"),
        "",
        null,
        1,
        10,
        undefined,
        "landingPage=https://example.gov"
      )
      .subscribe();

    const req = httpMock.expectOne(
      (r) => r.method === "GET" && r.url.startsWith(RMMAPI + "records?")
    );
    req.flush({ ResultCount: 0, ResultData: [] });
  });

  it("sends the panel's topic filter under the parameter the backend announces", () => {
    const search = () =>
      service
        .searchPhrase(
          freeTextQuery("gallium"),
          "",
          null,
          1,
          10,
          undefined,
          "@type=SRD&topic.tag=Materials,Physics"
        )
        .subscribe();
    const records = () =>
      httpMock.expectOne(
        (r) => r.method === "GET" && r.url.startsWith(RMMAPI + "records?")
      );

    search();
    let req = records();
    expect(req.request.url).toContain("&topic.tag=Materials,Physics");
    req.flush({
      ResultCount: 0,
      ResultData: [],
      FacetParams: { topics: "topic.level1" },
    });

    search();
    req = records();
    expect(req.request.url).toContain("@type=SRD&topic.level1=Materials,Physics");
    expect(req.request.url).not.toContain("topic.tag=");
    req.flush({ ResultCount: 0, ResultData: [] });
  });

  it("never uses the SI endpoint for the keyword facet-count fetch", () => {
    aiMode = true;
    service
      .fetchAllForFacetCounts(freeTextQuery("entropy"), "", 5000, "@type=SRD")
      .subscribe();

    httpMock.expectNone(NL_URL);
    const req = httpMock.expectOne(
      (r) => r.method === "GET" && r.url.startsWith(RMMAPI + "records?")
    );
    expect(req.request.url).toContain("size=5000");
    req.flush({ ResultCount: 0, ResultData: [] });
  });

  it("stops replaying the last response once it is cleared", () => {
    service
      .searchPhrase(freeTextQuery("entropy"), "", null, 1, 10)
      .subscribe();
    httpMock
      .expectOne((r) => r.url.startsWith(RMMAPI + "records?"))
      .flush({ ResultCount: 1, ResultData: [{}] });

    service.clearSearchResponse();

    const replayed: any[] = [];
    service.watchSearchResponse().subscribe((resp) => replayed.push(resp));
    expect(replayed).toEqual([null]);
  });

  it("puts mode=si in the URL of an SI search, so the link reproduces it", () => {
    const router = TestBed.inject(Router);
    const navigate = jest.spyOn(router, "navigate").mockResolvedValue(true);
    aiMode = true;
    service.search("reference data for gallium");
    expect(navigate).toHaveBeenCalledWith(["/search"], {
      queryParams: { q: "reference data for gallium", mode: "si" },
    });
  });

  it("re-runs instead of navigating when the search is already on screen", () => {
    const router = TestBed.inject(Router);
    const navigate = jest.spyOn(router, "navigate").mockResolvedValue(true);
    jest
      .spyOn(router, "url", "get")
      .mockReturnValue("/search?q=reference%20data%20for%20gallium");
    let reruns = 0;
    service.watchSearchRerun().subscribe(() => reruns++);

    service.search("reference data for gallium");
    expect(reruns).toBe(1);
    expect(navigate).not.toHaveBeenCalled();

    service.search("entropy");
    expect(reruns).toBe(1);
    expect(navigate).toHaveBeenCalledWith(["/search"], {
      queryParams: { q: "entropy" },
    });
  });
});
