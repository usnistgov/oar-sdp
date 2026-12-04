import { Injectable } from "@angular/core";
// import { URLSearchParams } from '@angular/http';
import { HttpClient, HttpRequest, HttpParams } from "@angular/common/http";
import {
  Observable,
  throwError,
  BehaviorSubject,
  Subject,
  defer,
} from "rxjs";
import * as rxjsop from "rxjs/operators";
import { EMPTY } from "rxjs";
import * as _ from "lodash-es";
import { AppConfig, Config } from "../config-service/config.service";
import { SearchService } from "./search-service.service";
import { Router, NavigationExtras } from "@angular/router";
import { SDPQuery } from "../search-query/query";
import { SearchQueryService } from "../search-query/search-query.service";

/**
 * This class provides the Search service with methods to search for records from tha rmm.
 */
@Injectable({
  providedIn: "root",
})
export class RealSearchService implements SearchService {
  private pageSize = new BehaviorSubject<number>(10); // Default to 10 items per page
  private lastSearchResponse$ = new BehaviorSubject<any>(null); // broadcast unified response
  // nl2filter block of the latest SI (natural language) response; null otherwise
  private nlSearchInfo$ = new BehaviorSubject<any>(null);
  // Monotonic id so late SI responses can be recognized as stale and dropped
  private nlRequestSeq = 0;
  // Fires when the user submits the search that is already on screen
  private searchRerun$ = new Subject<void>();
  // /records parameter for the panel's topic selection. A backend that counts
  // topics by their first level announces the matching filter ("FacetParams");
  // without one the loose "topic.tag" is all there is.
  private topicFilterParam = "topic.tag";
  // The SI endpoint rejects sizes above this cap with HTTP 400
  private static readonly NL_MAX_SIZE = 100;
  // Facet fields the SI endpoint accepts in refine.facets
  private static readonly NL_FACET_FIELDS = [
    "topic.tag",
    "@type",
    "components.@type",
    "contactPoint.fn",
    "keyword",
    "isPartOf.@id",
  ];

  operators = {
    AND: "logicalOp=AND",
    OR: "logicalOp=OR",
    NOT: "logicalOp=NOT",
  };

  filterString = new BehaviorSubject<string>("");
  currentPage = new BehaviorSubject<number>(1);
  totalItems = new BehaviorSubject<number>(1);

  /**
   * Creates a new SearchService with the injected Http.
   * @param {HttpClient} http - The injected Http.
   * @constructor
   */
  constructor(
    private http: HttpClient,
    private router: Router,
    private appConfig: AppConfig,
    private searchQueryService: SearchQueryService
  ) {}

  /**
   * Watch total items (search result)
   */
  watchTotalItems(): Observable<any> {
    return this.totalItems.asObservable();
  }

  /**
   * Set total items (search result)
   * @param page
   */
  setTotalItems(totalItems: number) {
    this.totalItems.next(totalItems);
  }

  /**
   * Watch current page
   */
  watchCurrentPage(): Observable<any> {
    return this.currentPage.asObservable();
  }

  /**
   * Set curent page
   * @param page
   */
  setCurrentPage(page: number) {
    this.currentPage.next(page);
  }

  /**
   * Watch the filter string
   */
  watchFilterString(): Observable<any> {
    return this.filterString.asObservable();
  }

  /**
   * Set the filter string
   * @param filterString
   */
  setFilterString(filterString: string) {
    this.filterString.next(filterString);
  }

  /**
   * Run a search. In SI (natural language) mode plain sentences go to the
   * POST search/nl endpoint; everything else uses the regular GET request.
   * @return {string[]} The Observable for the HTTP request.
   */
  searchPhrase(
    query: SDPQuery,
    searchTaxonomyKey: string,
    queryAdvSearch?: string,
    page?: number,
    pageSize?: number,
    sortOrder?: string,
    filter?: string
  ): Observable<any> {
    const itemsPerPage = pageSize || this.pageSize.getValue();

    if (this.shouldUseNlSearch(query, searchTaxonomyKey, filter)) {
      return this.searchNl(
        query,
        searchTaxonomyKey,
        page,
        itemsPerPage,
        sortOrder,
        filter
      );
    }

    // An SI search that cannot use SI (field syntax such as keyword=x) runs
    // as a keyword search; say so instead of showing nothing.
    const asKeywords =
      this.searchQueryService.getResultsAiMode() && this.hasSearchText(query);
    this.publishNlInfo(asKeywords ? { keywordSyntax: true } : null);
    return this.searchRecords(
      query,
      searchTaxonomyKey,
      page,
      itemsPerPage,
      sortOrder,
      filter
    );
  }

  /**
   * SI mode only applies to a plain free-text sentence: no key=value rows and
   * no taxonomy key. Facet filters are supported through the endpoint's
   * "refine" parameter, so a filter only forces the regular records search
   * when it contains a field the SI endpoint does not accept. The mode is the
   * one of the results page (its URL), not the switch, which only applies to
   * the next submitted search.
   */
  private shouldUseNlSearch(
    query: SDPQuery,
    searchTaxonomyKey: string,
    filter?: string
  ): boolean {
    if (!this.searchQueryService.getResultsAiMode()) return false;
    if (!query || this.isEmpty(query.freeText)) return false;
    if (searchTaxonomyKey) return false;
    if (this.filterToRefineFacets(filter) === null) return false;
    const hasKeyValueRows = (query.queryRows || []).some(
      (row) => !this.isEmpty(row.fieldText) && !this.isEmpty(row.fieldValue)
    );
    return !hasKeyValueRows;
  }

  /**
   * Convert the panel's filter string (e.g. "topic.tag=A,B&@type=SRD") into
   * the SI endpoint's refine.facets object. Returns {} for no filter and
   * null when the filter contains a field the endpoint does not allow
   * (the caller then falls back to the regular records search).
   */
  private filterToRefineFacets(
    filter?: string
  ): { [field: string]: string[] } | null {
    if (!filter || filter === "NoFilter") return {};
    const facets: { [field: string]: string[] } = {};
    for (const segment of filter.split("&")) {
      if (!segment.trim()) continue;
      const eq = segment.indexOf("=");
      if (eq <= 0) return null;
      const field = segment.slice(0, eq).trim();
      if (RealSearchService.NL_FACET_FIELDS.indexOf(field) < 0) return null;
      const values = segment
        .slice(eq + 1)
        .split(",")
        .map((v) => v.trim())
        .filter((v) => !!v);
      if (!values.length) return null;
      facets[field] = (facets[field] || []).concat(values);
    }
    return facets;
  }

  /**
   * Map the portal's "field:direction" sort keys onto the SI endpoint's sort
   * enum. The implicit default (annotated:desc) is not sent, so SI results
   * keep the backend's relevance / sentence-derived ordering by default.
   */
  private sortToRefineSort(sortOrder?: string): string | undefined {
    if (!sortOrder || sortOrder === "annotated:desc") return undefined;
    const [field, direction] = sortOrder.split(":");
    if (field === "title") return "title";
    if (["annotated", "firstIssued", "modified"].indexOf(field) >= 0) {
      return direction === "asc" ? "oldest" : "newest";
    }
    return undefined;
  }

  /**
   * POST the user's sentence, as typed, to the natural language endpoint.
   * Late responses of superseded requests are dropped; any failure falls
   * back to the regular keyword search with the same text.
   */
  private searchNl(
    query: SDPQuery,
    searchTaxonomyKey: string,
    page: number,
    itemsPerPage: number,
    sortOrder?: string,
    filter?: string
  ): Observable<any> {
    // defer() so the request id is taken at subscribe time: observables that
    // are created but unsubscribed (cancelled searches) never claim "latest".
    return defer(() => {
      const requestId = ++this.nlRequestSeq;
      const body: any = {
        query: query.freeText.trim(),
        page: page || 1,
        size: Math.min(itemsPerPage, RealSearchService.NL_MAX_SIZE),
      };
      const refine = this.buildRefine(sortOrder, filter);
      if (refine) body.refine = refine;
      // Replace the previous interpretation while the sentence is being read
      this.publishNlInfo({ pending: true });

      return this.appConfig.getConfig().pipe(
        rxjsop.mergeMap((conf) =>
          this.http.post(conf.RMMAPI + "search/nl", body)
        ),
        // The response always flows to the direct subscriber (cancelled
        // searches are unsubscribed by the caller, which aborts the HTTP
        // request). Only the shared streams are gated on being the latest
        // request, so an out-of-order response can't overwrite newer info.
        rxjsop.tap((resp: any) => {
          if (requestId !== this.nlRequestSeq) return;
          this.nlSearchInfo$.next(
            resp && resp.nl2filter ? resp.nl2filter : null
          );
          this.lastSearchResponse$.next(resp);
        }),
        rxjsop.catchError((err) => {
          console.error(
            "SI search failed; falling back to keyword search: " +
              (err && err.status ? "HTTP " + err.status : "network error")
          );
          if (requestId === this.nlRequestSeq)
            this.publishNlInfo({ fallback: "llm_unavailable" });
          return this.searchRecords(
            query,
            searchTaxonomyKey,
            page,
            itemsPerPage,
            sortOrder,
            filter
          );
        })
      );
    });
  }

  /**
   * Assemble the refine block (facets + sort) or return null when there is
   * nothing to refine. Callers must have validated the filter through
   * shouldUseNlSearch() / filterToRefineFacets() first.
   */
  private buildRefine(
    sortOrder?: string,
    filter?: string
  ): { facets?: any; sort?: string } | null {
    const refine: { facets?: any; sort?: string } = {};
    const facets = this.filterToRefineFacets(filter);
    if (facets && Object.keys(facets).length) refine.facets = facets;
    const sort = this.sortToRefineSort(sortOrder);
    if (sort) refine.sort = sort;
    return Object.keys(refine).length ? refine : null;
  }

  /**
   * Watch what the latest search says about SI: null when there is nothing
   * to say (keyword results), {pending: true} while SI reads the sentence,
   * {keywordSyntax: true} when an SI search ran as a keyword search, or the
   * response's nl2filter block ({fallback, interpretation, filterId}).
   */
  watchNlSearchInfo(): Observable<any> {
    return this.nlSearchInfo$.asObservable();
  }

  private publishNlInfo(info: any): void {
    if (!_.isEqual(this.nlSearchInfo$.getValue(), info))
      this.nlSearchInfo$.next(info);
  }

  private hasSearchText(query: SDPQuery): boolean {
    if (!query) return false;
    if (!this.isEmpty(query.freeText)) return true;
    return (query.queryRows || []).some(
      (row) => !this.isEmpty(row.fieldText) && !this.isEmpty(row.fieldValue)
    );
  }

  /**
   * Returns an Observable for the HTTP GET request for the JSON resource.
   * @return {string[]} The Observable for the HTTP request.
   */
  private searchRecords(
    query: SDPQuery,
    searchTaxonomyKey: string,
    page: number,
    itemsPerPage: number,
    sortOrder?: string,
    filter?: string
  ): Observable<any> {
    let url: string;

    if (query.queryRows[0].fieldValue == "isPartOf.@id") {
      url =
        "/rmm/records?" +
        query.queryRows[0].fieldValue +
        "=" +
        query.queryRows[0].fieldText;
    } else {
      let searchPhraseValue = "";
      let finalKeyValueStr = "";

      if (
        query.freeText != null &&
        query.freeText != undefined &&
        query.freeText.trim() != ""
      ) {
        searchPhraseValue = "searchphrase=" + query.freeText.trim();
      }

      // Processing rows
      for (let i = 0; i < query.queryRows.length; i++) {
        if (typeof query.queryRows[i].operator === "undefined") {
          query.queryRows[i].operator = "AND";
        }

        if (i > 0) {
          if (query.queryRows[i].operator.trim() == "AND") {
            finalKeyValueStr += "&";
          } else {
            finalKeyValueStr +=
              "&" + this.operators[query.queryRows[i].operator] + "&";
          }
        }

        if (
          !this.isEmpty(query.queryRows[i].fieldText) &&
          !this.isEmpty(query.queryRows[i].fieldValue)
        ) {
          if (finalKeyValueStr[finalKeyValueStr.length - 1] != "&") {
            finalKeyValueStr = finalKeyValueStr.trim() + " ";
          }
          finalKeyValueStr +=
            query.queryRows[i].fieldValue +
            "=" +
            query.queryRows[i].fieldText.replace(/"/g, "");
        }
      }

      let keyString: string = searchTaxonomyKey
        ? "&topic.tag=" + searchTaxonomyKey
        : "";

      // Build URL with all parameters ensuring searchphrase is first and no leading '&'
      url = "records?";
      const parts: string[] = [];
      if (searchPhraseValue) parts.push(searchPhraseValue.trim());
      if (sortOrder) {
        // Handle case where sortOrder doesn't include direction
        if (sortOrder.includes(":")) {
          const [field, direction] = sortOrder.split(":");
          parts.push("sort." + direction + "=" + field);
        } else {
          // Default to ascending sort when no direction specified
          parts.push("sort.asc=" + sortOrder);
        }
      }
      if (finalKeyValueStr.trim() != "") parts.push(finalKeyValueStr.trim());
      if (keyString) parts.push(keyString.replace(/^&/, "").trim());
      if (filter && filter != "NoFilter")
        parts.push(this.toRecordsFilter(filter.trim()));
      if (page) {
        parts.push("page=" + page);
        parts.push("size=" + itemsPerPage);
      }
      url += parts.join("&");
      // Include required fields
      url +=
        (parts.length ? "&" : "") +
        "include=ediid,description,title,keyword,topic.tag,contactPoint,annotated," +
        "components.@type,@type,doi,landingPage,firstIssued,modified&exclude=_id";
    }

    return this.appConfig.getConfig().pipe(
      rxjsop.mergeMap((conf) => this.http.get(conf.RMMAPI + url)),
      rxjsop.tap((resp: any) => {
        const announced = resp?.FacetParams?.topics;
        this.topicFilterParam =
          typeof announced === "string" && announced ? announced : "topic.tag";
        this.lastSearchResponse$.next(resp);
      }),
      rxjsop.catchError((err) => {
        console.error("Failed to complete search: " + JSON.stringify(err));
        return throwError(err);
      })
    );
  }

  /**
   * The panel's topic selection ("topic.tag=A,B") names first-level topics.
   * Send it under the parameter the backend announced for them, so the
   * result is the set the topic counts describe. Topics typed into the
   * search box are not filters and keep matching loosely.
   */
  private toRecordsFilter(filter: string): string {
    return filter
      .split("&")
      .map((segment) =>
        segment.startsWith("topic.tag=")
          ? this.topicFilterParam + segment.slice("topic.tag".length)
          : segment
      )
      .join("&");
  }

  /**
   * Check if a string object is empty
   * @param stringValue
   */
  isEmpty(stringValue: string) {
    return (
      stringValue == null ||
      stringValue == undefined ||
      stringValue.trim() == ""
    );
  }

  /**
   * Convert the text from search text box into url parameter. For example,
   * convert "Research Topic=water" to "topic.tag%3Dwater"
   * convert "Research Topic=water OR Research Topic=fire" to "topic.tag%3Dwater&logicalOp%3DOR=&topic.tag%3Dfire"
   * @param searchValue - search value typically from the search text box
   */
  convertSearchvalue(searchValue: string): string {
    let searchString = "";
    if (!searchValue) return searchString;

    searchString = searchValue.trim();
    // Strip spaces around "="
    searchString = searchString.replace(new RegExp(" =", "g"), "=");
    searchString = searchString.replace(new RegExp("= ", "g"), "=");

    // Reserve everything in quotes
    let quotes = searchString.match(/\"(.*?)\"/g);

    if (quotes) {
      for (let i = 0; i < quotes.length; i++) {
        if (quotes[i].match(/\"(.*?)\"/)[1].trim() != "")
          searchString = searchString.replace(
            new RegExp(quotes[i].match(/\"(.*?)\"/)[1], "g"),
            "Quooooote" + i
          );
        else searchString = searchString.replace(quotes[i], "Quooooote" + i);
      }
    }

    searchString = searchString.replace(/ OR /g, "&logicalOp=OR&");
    searchString = searchString.replace(/ NOR /g, "&logicalOp=NOR&");
    searchString = searchString.replace(/ AND /g, "&logicalOp=AND&");
    searchString = searchString.replace(/ /g, "&");

    // Restore the contents in quotes
    if (quotes) {
      for (let i = 0; i < quotes.length; i++) {
        if (quotes[i].match(/\"(.*?)\"/)[1].trim() != "")
          searchString = searchString.replace(
            new RegExp("Quooooote" + i, "g"),
            quotes[i].match(/\"(.*?)\"/)[1]
          );
        else searchString = searchString.replace("Quooooote" + i, quotes[i]);
      }
    }
    return searchString;
  }

  /**
   * Returns an Observable for the HTTP GET request for the JSON resource.
   * @return {string[]} The Observable for the HTTP request.
   */
  searchPhraseTest(
    searchValue: string,
    searchTaxonomyKey: string,
    queryAdvSearch: string
  ): Observable<any> {
    // url is relative until we're ready to submit
    let url = "records?";
    let params = new HttpParams();

    if (queryAdvSearch === "yes" && !_.includes(searchValue, "searchphrase")) {
      url += searchValue;
    } else {
      params.set("searchphrase", searchValue);
      params.set("topic.tag", searchTaxonomyKey);
    }

    return this.appConfig.getConfig().pipe(
      rxjsop.mergeMap((conf) => {
        return this.http.get(conf.RMMAPI + url, { params: params });
      }),
      rxjsop.catchError((err) => {
        console.error("Failed to complete search: " + JSON.stringify(err));
        return throwError(err);
      })
    );
  }

  /**
   * Behavior subject to remotely set the search value.
   */
  private _remoteQueryValue: BehaviorSubject<object> =
    new BehaviorSubject<object>({
      queryString: "",
      searchTaxonomyKey: "",
      queryAdvSearch: "yes",
    });
  public _watchQueryValue(subscriber) {
    this._remoteQueryValue.subscribe(subscriber);
  }

  public setQueryValue(
    queryString: string = "",
    searchTaxonomyKey: string = "",
    queryAdvSearch: string = "yes"
  ) {
    if (queryString == null) queryString = "";
    let lq = queryString.replace(/searchphrase=/g, "");
    this._remoteQueryValue.next({
      queryString: lq,
      searchTaxonomyKey: searchTaxonomyKey,
      queryAdvSearch: queryAdvSearch,
    });
  }

  /**
   * Navigate to the search page with given search value. SI searches carry
   * "mode=si" so the link reproduces them. Submitting the search that is
   * already on screen is not a navigation (the router ignores it), so that
   * case asks the results page to run the search again instead.
   * @param searchValue
   * @param url
   */
  public search(searchValue: string, url?: string): void {
    const queryParams: any = { q: searchValue };
    if (this.searchQueryService.getAiMode()) queryParams.mode = "si";
    const params: NavigationExtras = { queryParams };

    const target = this.router.serializeUrl(
      this.router.createUrlTree(["/search"], params)
    );
    if (target === this.router.url) {
      this.rerunSearch();
      return;
    }

    this.router.navigate(["/search"], params);
  }

  rerunSearch(): void {
    this.searchRerun$.next();
  }

  watchSearchRerun(): Observable<void> {
    return this.searchRerun$.asObservable();
  }

  watchPageSize(): Observable<any> {
    return this.pageSize.asObservable();
  }

  setPageSize(size: number) {
    this.pageSize.next(size);
  }

  watchSearchResponse(): Observable<any> {
    return this.lastSearchResponse$.asObservable();
  }

  clearSearchResponse(): void {
    if (this.lastSearchResponse$.getValue() !== null)
      this.lastSearchResponse$.next(null);
  }

  /**
   * For results whose response carries no counts of its own (a backend
   * without a facet block): fetch the records so the panel can count them.
   */
  fetchAllForFacetCounts(
    query: SDPQuery,
    searchTaxonomyKey: string,
    maxSize: number,
    filter?: string
  ): Observable<any> {
    // Build a lightweight include list (only fields needed for facet counting)
    let clone: SDPQuery = JSON.parse(JSON.stringify(query));
    // Force first page only
    let baseUrl = this.buildFacetOnlyUrl(
      clone,
      searchTaxonomyKey,
      filter,
      maxSize
    );
    return this.appConfig.getConfig().pipe(
      rxjsop.mergeMap((conf) => this.http.get(conf.RMMAPI + baseUrl)),
      rxjsop.catchError((err) => throwError(err))
    );
  }

  // Helper builds facet-only URL (no export outside service)
  private buildFacetOnlyUrl(
    query: SDPQuery,
    searchTaxonomyKey: string,
    filter: string,
    size: number
  ): string {
    let searchPhraseValue = query.freeText
      ? "searchphrase=" + query.freeText.trim()
      : "";
    let finalKeyValueStr = "";
    for (let i = 0; i < query.queryRows.length; i++) {
      let row = query.queryRows[i];
      if (!row.fieldText || !row.fieldValue) continue;
      if (finalKeyValueStr && row.operator && row.operator !== "AND") {
        finalKeyValueStr += "&" + this.operators[row.operator] + "&";
      } else if (finalKeyValueStr) {
        finalKeyValueStr += "&";
      }
      finalKeyValueStr +=
        row.fieldValue + "=" + row.fieldText.replace(/"/g, "");
    }
    let keyString = searchTaxonomyKey ? "topic.tag=" + searchTaxonomyKey : "";
    let url = "records?";
    const parts: string[] = [];
    if (searchPhraseValue) parts.push(searchPhraseValue);
    if (finalKeyValueStr) parts.push(finalKeyValueStr);
    if (keyString) parts.push(keyString);
    if (filter && filter !== "NoFilter") parts.push(filter.trim());
    parts.push("page=1");
    parts.push("size=" + size);
    url += parts.join("&");
    url +=
      (parts.length ? "&" : "") +
      "include=keyword,topic.tag,contactPoint,components.@type,@type&exclude=_id";
    return url;
  }
}
