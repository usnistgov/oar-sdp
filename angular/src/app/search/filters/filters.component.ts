import {
  Component,
  OnInit,
  OnDestroy,
  Inject,
  Input,
  AfterViewInit,
  Output,
  EventEmitter,
  SimpleChanges,
} from "@angular/core";
import { SelectItem } from "primeng/api";
import { TreeNode } from "primeng/api";
// import { Message } from 'primeng/components/common/api';
import { Message } from "primeng/api";
import { SDPQuery } from "../../shared/search-query/query";
import { SearchService, SEARCH_SERVICE } from "../../shared/search-service";
import { SearchQueryService } from "../../shared/search-query/search-query.service";
import {
  TaxonomyListService,
  SearchfieldsListService,
} from "../../shared/index";
import * as _ from "lodash-es";
import {
  trigger,
  state,
  style,
  animate,
  transition,
} from "@angular/animations";
// (removed take/filter imports after simplifying aggregation logic)

type FacetValue = { value: string; count: number; label?: string };
// Counts the backend computed over the whole matched set, whichever endpoint answered
type ServerFacets = {
  topics: FacetValue[];
  resourceTypes: FacetValue[];
  components: FacetValue[];
  authors: FacetValue[];
  keywords: FacetValue[];
  collections: FacetValue[];
};

// "Science Theme" records are the collection portals; users know them as collections
const RESOURCE_TYPE_LABELS: { [type: string]: string } = {
  "Science Theme": "Collection",
};

@Component({
  selector: "app-filters",
  templateUrl: "./filters.component.html",
  styleUrls: ["./filters.component.css"],
  animations: [
    trigger("expand", [
      state("closed", style({ height: "40px" })),
  state("collapsed", style({ height: "260px" })),
      state("expanded", style({ height: "*" })),
      transition("expanded <=> collapsed", animate("625ms")),
      transition("expanded <=> closed", animate("625ms")),
      transition("closed <=> collapsed", animate("625ms")),
    ]),
    trigger("expandOptions", [
      state("collapsed", style({ height: "0px" })),
      state("expanded", style({ height: "*" })),
      transition("expanded <=> collapsed", animate("625ms")),
    ]),
    trigger("filterExpand", [
      state("collapsed", style({ width: "40px" })),
      state("expanded", style({ width: "*" })),
      transition("expanded <=> collapsed", animate("625ms")),
    ]),
  ],
})
export class FiltersComponent implements OnInit, AfterViewInit, OnDestroy {
  searchResults: any[] = [];
  suggestedThemes: string[] = [];
  suggestedKeywords: string[] = [];
  suggestedKeywordsLkup: any = {};
  suggestedAuthors: string[] = [];
  selectedAuthor: any[] = [];
  selectedKeywords: any[] = [];
  selectedThemes: any[] = [];
  selectedComponents: any[] = [];
  selectedComponentsNode: any[] = [];
  selectedResourceType: any[] = [];
  selectedResourceTypeNode: any[] = [];
  selectedAuthorDropdown: boolean = false;
  resourceTypes: SelectItem[] = [];
  resourceTypesAllArray: string[] = [];
  uniqueRes: string[] = [];
  resourceTypesWithCount: TreeNode[] = [];
  authors: string[] = [];
  components: SelectItem[] = [];
  componentsAllArray: string[] = [];
  componentsWithCount: TreeNode[] = [];
  showComponents: string[] = ["Data File", "Access Page", "Subcollection"];
  MoreOptionsDisplayed: boolean = false;
  moreOptionsText: string = "Show More Options...";

  //  NIST theme
  themes: SelectItem[] = [];
  themesAllArray: string[] = [];
  unspecifiedCount: number = 0;
  uniqueThemes: string[] = [];
  themesWithCount: TreeNode[] = [];
  themesTree: TreeNode[] = [];
  showMoreLink: boolean = false;
  selectedThemesNode: any[] = [];

  componentsTree: TreeNode[] = [];
  collectionsTree: TreeNode[] = [];
  selectedCollectionsNode: any[] = [];
  resourceTypeTree: TreeNode[] = [];
  resultStatus: string;
  RESULT_STATUS = {
    success: "SUCCESS",
    noResult: "NO RESULT",
    userError: "USER ERROR",
    sysError: "SYS ERROR",
  };
  keywords: string[];
  searchResultsError: Message[] = [];
  searching: boolean = false;
  msgs: Message[] = [];
  status: string;
  fieldsArray: any[];
  fields: SelectItem[] = [];
  searchResType: string;
  searchResTopics: string;
  searchRecord: string;
  searchAuthors: string;
  searchKeywords: string;
  displayFields: string[] = [];
  queryAdvSearch: string;
  page: number = 1;
  isActive: boolean = true;
  filterClass: string;
  resultsClass: string;
  nodeExpanded: boolean = true;
  comheight: string; // parent div height
  comwidth: string; // parent div width
  dropdownLabelLengthLimit: number = 30;
  // Loading flags for deferred facets
  recordHasLoading: boolean = true; // components.@type counts may arrive later
  themeLoading: boolean = true;
  resourceTypeLoading: boolean = true;
  fullFacetCountsInFlight: boolean = false; // made public for template gating
  fullFacetCountsComplete: boolean = false; // made public for template gating
  private fullFacetCountsSubscription: any = null;
  private searchResponseSub: any = null;
  // Which result set the counts on screen were built for (null: none yet)
  private facetSource: string | null = null;

  filterStyle = {
    width: "100%",
    "background-color": "white",
    "font-weight": "400",
    "font-style": "italic",
    "font-family": "sans-serif",
  };

  ResourceTypeStyle = {
    width: "auto",
    "background-color": "white",
    "border-width": "0",
    "font-family": "sans-serif",
  };

  recordHasStyle = {
    width: "auto",
    "background-color": "white",
    "border-width": "0",
    "font-family": "sans-serif",
  };
  researchTopicStyle = {
    width: "100%",
    "background-color": "white",
    "border-width": "0",
    "font-family": "sans-serif",
  };

  //Error handling
  queryStringErrorMessage: string = "";
  queryStringError: boolean = false;
  errorMessage: string;
  exception: string;
  errorMsg: string;

  @Input() searchValue: string;
  @Input() searchTaxonomyKey: string;
  @Input() parent: HTMLElement; // parent div
  @Input() filterWidthNum: number;
  @Input() mobileMode: boolean = false;
  @Output() filterMode = new EventEmitter<string>(); // normal or collapsed

  constructor(
    @Inject(SEARCH_SERVICE) private searchService: SearchService,
    public searchQueryService: SearchQueryService,
    public taxonomyListService: TaxonomyListService,
    public searchFieldsListService: SearchfieldsListService
  ) {
    this.searchFieldsListService.watchFields().subscribe((fields) => {
      this.toSortItems(fields);
    });
  }

  // Track last outbound filter string to suppress only exact echoes
  private lastOutboundFilterString: string | null = null;
  private filterWatcherSub: any = null;

  /**
   * If search value changed, clear the filters and refresh the search result.
   * @param changes - changed detected
   */
  ngOnChanges(changes: SimpleChanges) {
    if (changes.filterWidthNum != undefined && changes.filterWidthNum != null) {
      if (
        changes.filterWidthNum.currentValue !=
        changes.filterWidthNum.previousValue
      ) {
        if (changes.filterWidthNum.currentValue < 40) this.isActive = false;
        else this.isActive = true;
      }
    }

    if (changes.searchValue != undefined && changes.searchValue != null) {
      if (
        changes.searchValue.currentValue != changes.searchValue.previousValue ||
        changes.searchTaxonomyKey.currentValue !=
          changes.searchTaxonomyKey.previousValue
      ) {
        //Clear filters when we conduct a new search
        this.clearFilters();
        this.resetFacetState();
        this.onSearchValueChanged();
      }
    }
  }

  /**
   * Forget the current counts so the next response rebuilds the panel.
   */
  private resetFacetState() {
    if (this.fullFacetCountsSubscription) {
      this.fullFacetCountsSubscription.unsubscribe();
      this.fullFacetCountsSubscription = null;
    }
    this.facetSource = null;
    this.fullFacetCountsInFlight = false;
    this.fullFacetCountsComplete = false;
    // Show skeletons again for all facet groups until rebuilt
    this.recordHasLoading = true;
    this.themeLoading = true;
    this.resourceTypeLoading = true;
  }

  ngOnInit() {
    this.msgs = [];
    this.searchResultsError = [];
    this.MoreOptionsDisplayed = false;
    // Subscribe to unified search response stream. When results arrive, build filters.
    this.searchResponseSub = this.searchService.watchSearchResponse().subscribe((resp:any)=>{
      if(!resp || !resp.ResultData) return;
      // A different interpretation of an SI search (or its full-text fallback) is a
      // different result set, and so is a keyword response.
      const source = resp.nl2filter ? "si:" + (resp.nl2filter.filterId || "fallback") : "keyword";
      if (source !== this.facetSource) {
        this.resetFacetState();
        this.facetSource = source;
      }
      this.onSuccess(resp.ResultData, this.serverFacets(resp));
    });

    // Sync external filter string -> selection state (chips / removal / reset)
    this.filterWatcherSub = this.searchService.watchFilterString().subscribe(str => {
      if(this.lastOutboundFilterString === str) return; // ignore self echo
      this.applyFilterStringToSelections(str);
    });
  }

  ngOnDestroy(): void {
    if(this.searchResponseSub) { try { this.searchResponseSub.unsubscribe(); } catch {} }
    if(this.fullFacetCountsSubscription) { try { this.fullFacetCountsSubscription.unsubscribe(); } catch {} }
    if(this.filterWatcherSub) { try { this.filterWatcherSub.unsubscribe(); } catch {} }
  }

  toggleMoreOptions() {
    this.MoreOptionsDisplayed = !this.MoreOptionsDisplayed;
    if (this.MoreOptionsDisplayed) {
      this.moreOptionsText = "Show Less";
    } else {
      this.moreOptionsText = "Show More Options...";
    }
  }

  toggleExpand(expand: boolean): void {
    const prev = this.showMoreLink;
    this.showMoreLink = !expand; // true means collapsed mode (show more link visible)
    // If user just requested collapse (transition from expanded -> collapsed), scroll to top of filters area
    if (this.showMoreLink && !prev) {
      // Use setTimeout to allow DOM/animation state to apply before scrolling
      setTimeout(() => {
        try {
          // Scroll the window so the top of the filters (left column) is visible
          window.scrollTo({ top: 0, behavior: 'smooth' });
        } catch {}
      }, 0);
    }
  }

  /**
   * After view init, make the filter width the same as parent div in the parent component
   * Default width is 400px.
   */
  ngAfterViewInit() {
    if (this.parent) this.comwidth = this.parent.clientWidth + "px";
    else this.comwidth = "400px";
  }

  onSearchValueChanged() {
    this.searchService.setQueryValue(this.searchValue, "", "");
    this.queryStringErrorMessage = this.searchQueryService.validateQueryString(
      this.searchValue
    );
    if (!this.queryStringErrorMessage) {
      this.queryStringError = true;
    }

    let lSearchValue = this.searchValue.replace(/  +/g, " ");

    //Convert to a query then search
    this.doSearch(
      this.searchQueryService.buildQueryFromString(
        lSearchValue,
        null,
        this.fields
      )
    );
  }


  /**
   * Do the search
   * @param query - search query
   * @param searchTaxonomyKey - Taxonomy keys if any
   */
  doSearch(query: SDPQuery, searchTaxonomyKey?: string) {
  // Deprecated: Filters no longer trigger their own network search.
  this.msgs = [];
  this.searchResultsError = [];
  this.selectedResourceTypeNode = [];
  this.selectedThemesNode = [];
  this.selectedComponentsNode = [];
  // Leave spinner management to results component / unified stream.
  }

  /**
   * Sort the given fields and populate this.fields
   * @param fields
   */
  toSortItems(fields: any[]) {
    this.fieldsArray = fields;
    let sortItems: SelectItem[] = [];
    this.fields = [];
    let dupFound: boolean = false;

    if (fields && fields.length > 0) {
      for (let field of fields) {
        if (_.includes(field.tags, "filterable")) {
          if (field.type !== "object") {
            if (field.name !== "component.topic.tag") {
              dupFound = false;
              for (let item of sortItems) {
                if (item.label == field.label && item.value == field.name) {
                  dupFound = true;
                  break;
                }
              }
              if (!dupFound)
                sortItems.push({ label: field.label, value: field.name });
            }
          }
        }

        if (_.includes(field.tags, "searchable")) {
          let lValue = field.name.replace("component.", "components.");

          dupFound = false;
          for (let item of this.fields) {
            if (item.label == field.label && item.value == lValue) {
              dupFound = true;
              break;
            }
          }
          if (!dupFound)
            this.fields.push({ label: field.label, value: lValue });
        }
      }
    }

    this.fields = _.sortBy(this.fields, ["label", "value"]);
  }

  /**
   * call the Search service with parameters
   */
  // Deprecated original search() method removed; ResultsComponent is now the single search initiator.

  /**
   * If Search is successful, populate list of keywords themes and authors
   * @param searchResults
   * @param facets - counts the backend made over the whole matched set, if it sent any
   */
  onSuccess(searchResults: any[], facets?: ServerFacets | null) {
    this.resultStatus = this.RESULT_STATUS.success;
    this.searchResults = searchResults;
    this.searchResultsError = [];
    if (searchResults.length === 0) {
      this.resultStatus = this.RESULT_STATUS.noResult;
    }
    // If we've already built full counts, do nothing.
    if (this.fullFacetCountsComplete) return;
    if (facets) {
      this.buildFacetCountsFromFacets(facets);
      this.fullFacetCountsComplete = true;
      return;
    }
  // Build initial facet counts immediately BUT keep skeletons showing (finalPass = false)
  // so that we do NOT display partial first-page-only facet counts while expanded fetch runs.
  this.buildFacetCounts(this.searchResults, false);
    // Attempt expanded fetch only in runtime (skip if already in-flight or no search service method)
    if (this.fullFacetCountsInFlight) return;
    this.fullFacetCountsInFlight = true;
    const MAX_FULL_FACET_SIZE = 5000; // safety upper bound
    const targetSize = MAX_FULL_FACET_SIZE;
    const lSearchValue = this.searchValue ? this.searchValue.replace(/  +/g, ' ') : '';
    const q = this.searchQueryService.buildQueryFromString(lSearchValue, null, this.fields);
    // Mark loading for possible UI skeletons
    this.recordHasLoading = true; this.themeLoading = true; this.resourceTypeLoading = true;
    this.fullFacetCountsSubscription = this.searchService.fetchAllForFacetCounts(q, this.searchTaxonomyKey, targetSize, this.searchService['filterString']?.getValue?.()).subscribe(expanded => {
      if (expanded && expanded.ResultData && expanded.ResultData.length) {
        this.buildFacetCounts(expanded.ResultData, true); // final pass
      } else {
        // No expanded data; finalize by clearing skeletons while retaining initial counts
        this.setFacetLoadingComplete();
      }
      this.fullFacetCountsComplete = true;
      this.fullFacetCountsInFlight = false;
    }, _e => {
      // Expanded fetch failed; keep initial counts, just clear skeletons
      this.setFacetLoadingComplete();
      this.fullFacetCountsComplete = true;
      this.fullFacetCountsInFlight = false;
    });
  }

  /** Type of Resource node: shown with its friendly label, filtered by its type name. */
  private resourceTypeNode(type: string, count: number): TreeNode {
    return {
      label: (RESOURCE_TYPE_LABELS[type] || type) + "-" + count,
      data: type,
      key: type, // fix unselectable filters in primeng 17
    };
  }

  private buildFacetCounts(data: any[], finalPass: boolean = true) {
    this.collectionsTree = [];
    this.themesWithCount = [];
    this.componentsWithCount = [];
    this.keywords = this.collectKeywords(data);
    this.collectThemes(data);
    this.resourceTypes = this.collectResourceTypes(data);
    this.collectThemesWithCount();
    this.components = this.collectComponents(data);
    this.collectComponentsWithCount();
    this.collectResourceTypesWithCount();
    this.authors = this.collectAuthors(data);
    this.buildFacetTrees(finalPass);
  }

  /**
   * The counts a response carries for its whole matched set, or null when the
   * panel has to count records itself. The SI endpoint and /records name and
   * shape them differently.
   */
  private serverFacets(resp: any): ServerFacets | null {
    const facets = resp.Facets;
    if (!facets || typeof facets !== "object") return null;
    const values = (items: any, key: string): FacetValue[] =>
      (Array.isArray(items) ? items : [])
        .filter((item: any) => item && typeof item[key] === "string" && item[key].trim() !== "")
        .map((item: any) => ({ value: item[key], count: item.count }));
    if (resp.nl2filter) {
      return {
        topics: values(facets["topic.tag"], "value"),
        resourceTypes: values(facets["@type"], "value"),
        components: values(facets["components.@type"], "value"),
        authors: values(facets["contactPoint.fn"], "value"),
        keywords: values(facets["keyword"], "value"),
        collections: values(facets["isPartOf.@id"], "value").map((entry, i) => ({
          ...entry,
          label: facets["isPartOf.@id"][i]?.label || entry.value,
        })),
      };
    }
    // /records counts topics by their first level. Only a backend that also names a
    // filter for that ("FacetParams") returns those records when a topic is ticked;
    // otherwise (older or Java RMM) the panel keeps counting the way the filter matches.
    if (!resp.FacetParams?.topics || !Array.isArray(facets.topics)) return null;
    // Types keep their namespace here ("nrdp:DataFile"). Entries without one count
    // other products (papers, patents, code), which a record filter cannot select.
    const types = (items: any): FacetValue[] =>
      values(items, "type")
        .filter((entry) => entry.value.includes(":"))
        .map((entry) => ({ ...entry, value: entry.value.split(":").pop() }));
    return {
      topics: values(facets.topics, "tag"),
      resourceTypes: types(facets.resourceTypes),
      components: types(facets.components),
      authors: values(facets.authors, "name"),
      keywords: values(facets.keywords, "keyword"),
      collections: values(facets.collections, "id").map((entry) => ({
        ...entry,
        label:
          (facets.collections || []).find((c: any) => c.id === entry.value)?.title ||
          entry.value,
      })),
    };
  }

  /**
   * Fill the panel from counts the backend made over every matching record.
   * Labels and values match the ones buildFacetCounts() derives from records.
   */
  private buildFacetCountsFromFacets(facets: ServerFacets) {
    const node = (label: string, count: number): TreeNode => ({
      label: label + "-" + count,
      data: label,
      key: label,
    });

    this.themesWithCount = facets.topics.map((e) => node(e.value, e.count));
    this.showMoreLink = this.themesWithCount.length > 5;
    this.resourceTypesWithCount = facets.resourceTypes
      .map((e) => this.resourceTypeNode(_.startCase(e.value), e.count))
      .filter((n) => n.data.toLowerCase() !== "dataset");
    this.componentsWithCount = facets.components
      .map((e) => node(_.startCase(e.value), e.count))
      .filter((n) => this.showComponents.includes(n.data));
    // Node data is the collection id (the filter value); the label is its title
    this.collectionsTree = facets.collections.length
      ? [{
          label: "Collection -",
          expanded: true,
          key: "Collection",
          children: facets.collections.map((e) => ({
            label: (e.label || e.value).replace(/-/g, "\u2011") + "-" + e.count,
            data: e.value,
            key: e.value,
          })),
        }]
      : [];
    this.authors = facets.authors.map((e) => e.value);
    // Keyword values may hold several keywords separated by semicolons
    this.keywords = _.uniq(_.flatMap(facets.keywords, (e) => e.value.split(";")));
    this.buildFacetTrees(true);
  }

  private buildFacetTrees(finalPass: boolean) {
    let compNoData = false;
    if (this.componentsWithCount.length == 0) {
      compNoData = true;
      this.componentsWithCount = [
        { label: 'DataFile - 0', data: 'DataFile', key: 'DataFile' },
        { label: 'AccessPage - 0', data: 'AccessPage', key: 'AccessPage' },
        { label: 'SubCollection - 0', data: 'Subcollection', key: 'SubCollection' }
      ];
      this.componentsTree = [{ label: 'Record has -', expanded: true, children: this.componentsWithCount, key: 'RecordHas' }];
      this.componentsTree[0].selectable = false;
      for (let i = 0; i < this.componentsWithCount.length; i++) this.componentsTree[0].children[i].selectable = false;
    }
    this.themesTree = [{ label: 'Research Topics -', expanded: true, children: this.themesWithCount, key: 'ResearchTopics' }];
    this.resourceTypeTree = [{ label: 'Type of Resource  -', expanded: true, children: this.resourceTypesWithCount, key: 'ResourceType' }];
    if (!compNoData) {
      this.componentsTree = [{ label: 'Record has -', expanded: true, children: this.componentsWithCount, key: 'RecordHas' }];
    }
    if (finalPass) {
      this.setFacetLoadingComplete();
    }
    this.searching = false;
  }

  private setFacetLoadingComplete() {
    this.recordHasLoading = false;
    this.themeLoading = false;
    this.resourceTypeLoading = false;
  }

  /**
   * If search is unsuccessful push the error message
   */
  onError(error: any[]) {
    this.searchResults = [];
    this.keywords = [];
    this.themes = [];
    this.msgs = [];

    if ((<any>error).status == 400) {
      this.resultStatus = this.RESULT_STATUS.userError;
    } else {
      this.resultStatus = this.RESULT_STATUS.sysError;
    }

    this.exception = (<any>error).ex;
    this.errorMsg = (<any>error).message;
    this.status = (<any>error).httpStatus;
    this.msgs.push({
      severity: "error",
      summary: this.errorMsg + ":",
      detail: this.status + " - " + this.exception,
    });
    this.searching = false;
  }

  /** How many filter values are selected, for the header badge. */
  get activeFilterCount(): number {
    const picked = (nodes: any[]) =>
      (nodes || []).filter((n: any) => n && n.data && n.data !== "undefined").length;
    return (
      picked(this.selectedThemesNode) +
      picked(this.selectedResourceTypeNode) +
      picked(this.selectedComponentsNode) +
      picked(this.selectedCollectionsNode) +
      (this.selectedAuthor || []).length +
      (this.selectedKeywords || []).length
    );
  }

  /**
   * Form the filter string and refresh the result page
   */
  filterResults() {
    let lFilterString: string = "";
    this.selectedThemes = [];
    this.selectedComponents = [];
    this.selectedResourceType = [];
    let themeSelected: boolean = false;
    let componentSelected: boolean = false;
    let resourceTypesSelected: boolean = false;
    let themeType = "";
    let compType = "";
    let resourceType = "";

    // Resource type
    if (this.selectedResourceTypeNode.length > 0) {
      lFilterString += "@type=";

      for (let res of this.selectedResourceTypeNode) {
        if (
          res &&
          typeof res.data !== "undefined" &&
          res.data !== "undefined"
        ) {
          resourceTypesSelected = true;
          this.selectedResourceType.push(res.data);
          resourceType += res.data + ",";

          lFilterString += res.data.replace(/\s/g, "") + ",";
        }
      }

      lFilterString = this.removeEndingComma(lFilterString);
    }

    // NIST Research topics
    if (this.selectedThemesNode.length > 0) {
      if (lFilterString != "") lFilterString += "&";

      lFilterString += "topic.tag=";

      for (let theme of this.selectedThemesNode) {
        if (
          theme != "undefined" &&
          typeof theme.data !== "undefined" &&
          theme.data !== "undefined"
        ) {
          themeSelected = true;
          this.selectedThemes.push(theme.data);
          themeType += theme.data + ",";

          lFilterString += theme.data.trim() + ",";
        }
      }
    }

    lFilterString = this.removeEndingComma(lFilterString);

    // Record has
    if (this.selectedComponentsNode.length > 0) {
      if (lFilterString != "") lFilterString += "&";

      lFilterString += "components.@type=";

      for (let comp of this.selectedComponentsNode) {
        if (
          comp != "undefined" &&
          typeof comp.data !== "undefined" &&
          comp.data !== "undefined"
        ) {
          componentSelected = true;
          this.selectedComponents.push(comp.data);
          compType += comp.data + ",";

          lFilterString += comp.data.replace(/\s/g, "") + ",";
        }
      }
    }

    lFilterString = this.removeEndingComma(lFilterString);

    // Collections
    const collectionIds = this.selectedCollectionsNode
      .filter((n: any) => n && n.data && n.data !== "undefined" && n.key !== "Collection")
      .map((n: any) => n.data);
    if (collectionIds.length) {
      if (lFilterString != "") lFilterString += "&";
      lFilterString += "isPartOf.@id=" + collectionIds.join(",");
    }

    // Authors and contributors
    if (this.selectedAuthor.length > 0) {
      if (lFilterString != "") lFilterString += "&";

      lFilterString += "contactPoint.fn=";

      for (let author of this.selectedAuthor) {
        lFilterString += author + ",";
      }
    }

    lFilterString = this.removeEndingComma(lFilterString);

    // Keywords
    if (this.selectedKeywords.length > 0) {
      if (lFilterString != "") lFilterString += "&";

      lFilterString += "keyword=";

      for (let keyword of this.selectedKeywords) {
        lFilterString += this.suggestedKeywordsLkup[keyword] + ",";
      }
    }

    lFilterString = this.removeEndingComma(lFilterString);
    if (!lFilterString) lFilterString = "NoFilter";

  this.lastOutboundFilterString = lFilterString;
  this.searchService.setFilterString(lFilterString);
  }

  /**
   * Parse an incoming filter query string (e.g. "@type=Dataset,Software&topic.tag=Fire&components.@type=AccessPage")
   * and update selection node arrays so UI checkmarks reflect external changes (chip removal/reset).
   */
  private applyFilterStringToSelections(filterStr: string){
    if(!filterStr || filterStr === 'NoFilter'){
      this.clearSelectionsOnly();
      return;
    }
    // Break into segments by '&'
    const segs = filterStr.split('&');
    const typeMap: {[k:string]: string[]} = {};
    for(const seg of segs){
      const [k, v] = seg.split('=');
      if(!k || !v) continue;
      const values = v.split(',').filter(x=>!!x);
      if(!typeMap[k]) typeMap[k] = [];
      typeMap[k].push(...values);
    }
    // Clear current selections
    this.clearSelectionsOnly();

    // Helper: find matching TreeNode(s) by comparing data with optional space-stripped normalization
    const findNodes = (tree: TreeNode[] | undefined, values: string[], spaceInsensitive: boolean = false): any[] => {
      if(!tree || !tree.length) return [];
      const root = tree[0];
      if(!root || !root.children) return [];
      const matches: any[] = [];
      const norm = (s:string) => spaceInsensitive ? s.replace(/\s/g,'').toLowerCase() : s.toLowerCase();
      const childIndex: {[k:string]: any} = {};
      root.children.forEach(ch => { if(ch && ch.data) childIndex[norm(String(ch.data))] = ch; });
      values.forEach(v => {
        const key = norm(String(v));
        if(childIndex[key]) matches.push(childIndex[key]);
      });
      return matches;
    };

    // Apply @type
    if(typeMap['@type']){
      // Original filter string removed spaces when emitting (@type=DataPublication) whereas tree nodes keep spaces ("Data Publication").
      // We therefore track both raw (no-space) and display (with-space) forms.
      const rawTypes = [...new Set(typeMap['@type'])];
      // Derive display form by reinserting spaces using simple startCase heuristic if tree node not found directly.
      const toDisplay = (val:string) => {
        // If an exact (case-insensitive) match exists among tree children (ignoring spaces) we will use that child.data directly later.
        // For label list we prefer tree node data; keep a fallback transformation.
        return _.startCase(val); // e.g. DataPublication -> Data Publication
      };
      // Map raw values to actual TreeNode references
      const typeNodes = findNodes(this.resourceTypeTree, rawTypes, true /* space insensitive */);
      this.selectedResourceTypeNode = typeNodes;
      this.selectedResourceType = typeNodes.map(n => n.data) || rawTypes.map(toDisplay);
    }
    // Apply topic.tag
    if(typeMap['topic.tag']){
      const topics = [...new Set(typeMap['topic.tag'])];
      const topicNodes = findNodes(this.themesTree, topics, false);
      this.selectedThemesNode = topicNodes;
      this.selectedThemes = topicNodes.map(n => n.data);
    }
    // Apply components.@type
    if(typeMap['components.@type']){
      const compsRaw = [...new Set(typeMap['components.@type'])];
      const compNodes = findNodes(this.componentsTree, compsRaw, true /* space insensitive */);
      this.selectedComponentsNode = compNodes;
      this.selectedComponents = compNodes.map(n => n.data);
    }
    // Apply collections (isPartOf.@id)
    if(typeMap['isPartOf.@id']){
      this.selectedCollectionsNode = findNodes(this.collectionsTree, [...new Set(typeMap['isPartOf.@id'])], false);
    }
    // Apply authors (contactPoint.fn)
    if(typeMap['contactPoint.fn']){
      // Direct value list; maintain selectedAuthor array used by filterResults()
      this.selectedAuthor = [...new Set(typeMap['contactPoint.fn'])];
    }
    // Apply keywords
    if(typeMap['keyword']){
      // Keywords are stored in their original form in the filter string; assign directly
      this.selectedKeywords = [...new Set(typeMap['keyword'])];
    }
  }

  /** Clear only selection arrays (do not emit/filter string) */
  private clearSelectionsOnly(){
    this.selectedThemes = [];
    this.selectedThemesNode = [];
    this.selectedComponents = [];
    this.selectedComponentsNode = [];
    this.selectedResourceType = [];
    this.selectedResourceTypeNode = [];
    this.selectedCollectionsNode = [];
    this.selectedAuthor = [];
    this.selectedKeywords = [];
    // leave authors/keywords for now; extend as needed
  }

  /**
   * Remove the ending comma of the given string
   * @param inputrString
   */
  removeEndingComma(inputrString: string): string {
    if (!inputrString) return "";

    if (inputrString[inputrString.length - 1] == ",")
      return inputrString.substr(0, inputrString.length - 1);
    else return inputrString;
  }

  /**
   * Create a list of suggested authors based on given search query
   * @param event - search query that user typed into the filter box
   */
  filterAuthors(event) {
    //in a real application, make a request to a remote url with the query and return filtered results, for demo we filter at client side
    let author = event.query;
    let filtered: any[] = [];
    let query = event.query;
    for (let i = 0; i < this.authors.length; i++) {
      let auth = this.authors[i];
      if (auth.toLowerCase().indexOf(author.toLowerCase()) >= 0) {
        filtered.push(auth);
      }
    }

    this.suggestedAuthors = filtered;
  }

  /**
   * Create a list of suggested keywords based on given search query
   * Because some keywords might be very long, for display purpose we only show the first few words in
   * the dropdown list.
   * suggestedKeywords - for display
   * suggestedKeywordsLkup - stores the real ketwords
   * @param event - search query that user typed into the keyword filter box
   */
  updateSuggestedKeywords(event: any) {
    let keyword = event.query.toLowerCase();
    this.suggestedKeywords = [];
    this.suggestedKeywordsLkup = {};

    // Handle current keyword: update suggested keywords and lookup
    for (let i = 0; i < this.keywords.length; i++) {
      let keyw = this.keywords[i].trim().toLowerCase();
      if (keyw.indexOf(keyword) >= 0) {
        //Avoid duplicate
        if (
          this.suggestedKeywordsLkup[this.shortenKeyword(keyw)] == undefined
        ) {
          this.suggestedKeywords.push(this.shortenKeyword(keyw));
          this.suggestedKeywordsLkup[this.shortenKeyword(keyw)] = keyw;
        }
      }
    }

    // Handle selected keyword: update suggested keywords lookup. Lookup array must cover all selected keywords.
    this.selectedKeywords.forEach((kw) => {
      for (let i = 0; i < this.keywords.length; i++) {
        let keyw = this.keywords[i].trim().toLowerCase();
        if (keyw.indexOf(kw.toLowerCase()) >= 0) {
          if (
            this.suggestedKeywordsLkup[this.shortenKeyword(keyw)] == undefined
          ) {
            this.suggestedKeywordsLkup[this.shortenKeyword(keyw)] = keyw;
          }
        }
      }
    });

    this.suggestedKeywords = this.sortAlphabetically(this.suggestedKeywords);
  }

  /**
   * Some keywords are very long. They cause problem when display both in suggested keyword list or
   * selected keyword list. This function returns the first few words of the input keyword. The length
   * of the return string is based on this.dropdownLabelLengthLimit but not exactly.
   * If the length of the input keyword is less than dropdownLabelLengthLimit, the input keyword will be returned.
   * Otherwise, It selects the first few words whose total length is just exceed the length limit followed by "...".
   * @param keyword
   * @returns Keyword abbreviate
   */
  shortenKeyword(keyword: string) {
    let keywordAbbr: string;

    //If the keyword length is greater than the maximum length, we want to truncate
    //it so that the length is close the maximum length.

    if (keyword.length > this.dropdownLabelLengthLimit) {
      let wordCount = 1;
      while (
        keyword.split(" ", wordCount).join(" ").length <
        this.dropdownLabelLengthLimit
      ) {
        wordCount++;
      }

      keywordAbbr = keyword.substring(
        0,
        keyword.split(" ", wordCount).join(" ").length
      );
      if (keywordAbbr.trim().length < keyword.length)
        keywordAbbr = keywordAbbr + "...";

      let i = 1;
      let tmpKeyword = keywordAbbr;
      while (
        Object.keys(this.suggestedKeywordsLkup).indexOf(tmpKeyword) >= 0 &&
        this.suggestedKeywordsLkup[tmpKeyword] != keyword &&
        i < 100
      ) {
        tmpKeyword = keywordAbbr + "(" + i + ")";
        i++;
      }
      keywordAbbr = tmpKeyword;
    } else keywordAbbr = keyword;

    return keywordAbbr;
  }

  /**
   * Sort arrays alphabetically
   * @param array - array to be sorted
   */
  sortAlphabetically(array: string[]) {
    var sortedArray: string[] = array.sort((n1, n2) => {
      if (n1 > n2) return 1;

      if (n1 < n2) return -1;

      return 0;
    });

    return sortedArray;
  }

  /**
   * Return filter icon image class based on filter status
   */
  getFilterImgClass() {
    if (this.isActive) {
      if (this.mobileMode) {
        return "faa faa-angle-double-up";
      } else {
        return "faa faa-angle-double-left";
      }
    } else {
      if (this.mobileMode) {
        return "faa faa-angle-double-down";
      } else {
        return "faa faa-angle-double-right";
      }
    }
  }

  /**
   * clear filters
   */
  clearFilters() {
    // Clear only selections & suggestion arrays that depend on them.
    this.selectedAuthor = [];
    this.selectedKeywords = [];
    this.selectedThemes = [];
    this.selectedThemesNode = [];
    this.selectedComponents = [];
    this.selectedComponentsNode = [];
    this.selectedResourceType = [];
    this.selectedResourceTypeNode = [];
    this.selectedCollectionsNode = [];
    this.selectedAuthorDropdown = false;

    // Do not rebuild facet trees here. That caused transient state where counts / ordering changed
    // and showMoreLink logic flickered (looked like topics disappeared). The next incoming search
    // response (already triggered by ResultsComponent due to filter string change) will rebuild
    // via onSuccess -> buildFacetCounts(). We only need to emit a neutral filter string.

    // Emit 'NoFilter' to clear chips; suppress echo loop tracking.
    this.lastOutboundFilterString = 'NoFilter';
    this.searchService.setFilterString('NoFilter');
  }

  /**
   * Get resource type from search result
   * @param searchResults search result
   */
  collectResourceTypes(searchResults: any[]) {
    let resourceTypes: SelectItem[] = [];
    let resourceTypesArray: string[] = [];
    let resourceTypesAllArray: string[] = [];
    let resultItemResourceType: string[] = [];
    let res: any[] = [];
    let resType: string;
    let tempType: any;
    this.resourceTypesAllArray = [];

    for (let resultItem of searchResults) {
      this.uniqueRes = [];
      let resTypeArray = resultItem["@type"];

      for (var i = 0; i < resTypeArray.length; i++) {
        resType = resTypeArray[i];
        let resourceTypeLabel = _.startCase(_.split(resType, ":")[1]);

        // Skip "Dataset" resource type
        if (resourceTypeLabel.toLowerCase() === "dataset") {
          continue;
        }
        
        this.uniqueRes.push(_.startCase(_.split(resType, ":")[1]));
        if (resourceTypesArray.indexOf(resType) < 0) {
          resourceTypes.push({
            label: _.startCase(_.split(resType, ":")[1]),
            value: _.startCase(_.split(resType, ":")[1]),
          });
          resourceTypesArray.push(resType);
        }
      }

      this.uniqueRes = this.uniqueRes.filter(this.onlyUnique);

      for (let res of this.uniqueRes) {
        this.resourceTypesAllArray.push(res);
      }
    }

    return resourceTypes;
  }

  /**
   * Collect resource type + count
   */
  collectResourceTypesWithCount() {
    this.resourceTypesWithCount = [];
    for (let res of this.resourceTypes) {
      let count: any;
      count = _.countBy(
        this.resourceTypesAllArray,
        _.partial(_.isEqual, res.value)
      )["true"];
      this.resourceTypesWithCount.push(this.resourceTypeNode(res.value, count));
    }
  }

  /**
   * For unique filter
   * @param value
   * @param index
   * @param self
   */
  onlyUnique(value, index, self) {
    return self.indexOf(value) === index;
  }

  /**
   * Get authors from search result
   * @param searchResults search result
   */
  collectAuthors(searchResults: any[]) {
    let authors: string[] = [];
    for (let resultItem of searchResults) {
      if (
        resultItem.contactPoint &&
        resultItem.contactPoint !== null &&
        resultItem.contactPoint.fn !== null
      ) {
        if (authors.indexOf(resultItem.contactPoint.fn) < 0) {
          authors.push(resultItem.contactPoint.fn);
        }
      }
    }
    return authors;
  }

  /**
   * Get keywords from search result
   * @param searchResults search result
   */
  collectKeywords(searchResults: any[]) {
    let kwords: string[] = [];
    let tempkeywords: string[] = [];

    for (let resultItem of searchResults) {
      if (
        resultItem.keyword &&
        resultItem.keyword !== null &&
        resultItem.keyword.length > 0
      ) {
        for (let keyword of resultItem.keyword) {
          //If keyword value contains semicolons, split them
          tempkeywords = keyword.split(";");
          for (let kw of tempkeywords) {
            if (kwords.indexOf(kw) < 0) {
              kwords.push(kw);
            }
          }
        }
      }
    }
    return kwords;
  }

  /**
   * Collect components from search results
   * @param searchResults - search results
   */
  collectComponents(searchResults: any[]) {
    let components: SelectItem[] = [];
    let componentsArray: string[] = [];
    let compType: string;
    let uniqueComp: string[] = [];

    this.componentsAllArray = [];

    for (let resultItem of searchResults) {
      if (
        resultItem["components"] != null &&
        resultItem["components"] != undefined &&
        resultItem["components"].length > 0
      ) {
        uniqueComp = [];
        let allcomponents = resultItem["components"];
        for (let component of allcomponents) {
          let resTypeArray = component["@type"];
          for (var i = 0; i < resTypeArray.length; i++) {
            compType = _.startCase(_.split(resTypeArray[i], ":")[1]);
            if (uniqueComp.indexOf(compType) < 0) uniqueComp.push(compType);

            if (
              compType != null &&
              compType != undefined &&
              _.includes(resTypeArray[i], "nrdp")
            ) {
              if (componentsArray.indexOf(resTypeArray[i]) < 0) {
                components.push({
                  label: compType,
                  value: compType,
                });
                componentsArray.push(resTypeArray[i]);
              }
            }
          }
        }

        for (let comp of uniqueComp) {
          this.componentsAllArray.push(comp);
        }
      }
    }
    return components;
  }

  /**
   * Collect components + count
   */
  collectComponentsWithCount() {
    this.componentsWithCount = [];
    for (let comp of this.components) {
      let count: any;
      if (this.showComponents.includes(comp.label)) {
        count = _.countBy(
          this.componentsAllArray,
          _.partial(_.isEqual, comp.value)
        )["true"];
        this.componentsWithCount.push({
          label: comp.label + "-" + count,
          data: comp.value,
          key: comp.value, // fix unselectable filters in primeng 17
        });
      }
    }
  }

  /**
   * Collect themes from Search results
   * @param searchResults - search results
   */
  collectThemes(searchResults: any[]) {
    let themes: SelectItem[] = [];
    let themesArray: string[] = [];

    let topicLabel: string;
    let data: string;
    this.themesAllArray = [];
    this.unspecifiedCount = 0;

    for (let resultItem of searchResults) {
      if (
        typeof resultItem.topic !== "undefined" &&
        resultItem.topic.length > 0
      ) {
        for (let topic of resultItem.topic) {
          topicLabel = _.split(topic.tag, ":")[0];
          topic = topic.tag;

          if (themesArray.indexOf(topicLabel) < 0) {
            themes.push({ label: topicLabel, value: topic });
            themesArray.push(topicLabel);
          }
        }
      } else {
        this.unspecifiedCount += 1;
      }
    }

    for (let resultItem of searchResults) {
      this.uniqueThemes = [];

      if (
        typeof resultItem.topic !== "undefined" &&
        resultItem.topic.length > 0
      ) {
        for (let topic of resultItem.topic) {
          topic = topic.tag;

          for (let theme of themes) {
            if (topic.toLowerCase().indexOf(theme.label.toLowerCase()) > -1) {
              this.uniqueThemes.push(theme.label);
            }
          }
        }

        this.themesAllArray = this.themesAllArray.concat(
          this.uniqueThemes.filter(this.onlyUnique)
        );
      }
    }

    this.themes = themes;
  }

  /**
   * Find the location of nth character in a string
   * @param string - string to search from
   * @param nth - occuence
   * @param char - character to search for
   * @returns position of the character
   */
  findNthOccurence(string, nth, char) {
    let index = 0;
    for (let i = 0; i < nth; i += 1) {
      if (index !== -1) index = string.indexOf(char, index + 1);
    }
    return index;
  }

  /**
   * Collect NIST themes + count
   */
  collectThemesWithCount() {
    let sortable: any[] = [];

    sortable = [];
    this.themesWithCount = [];
    for (let theme in _.countBy(this.themesAllArray)) {
      sortable.push([theme, _.countBy(this.themesAllArray)[theme]]);
    }

    sortable.sort(function (a, b) {
      return b[1] - a[1];
    });

    if (this.unspecifiedCount > 0) {
      sortable.push(["Unspecified", this.unspecifiedCount]);
    }

    for (var key in sortable) {
      this.themesWithCount.push({
        label: sortable[key][0] + "-" + sortable[key][1],
        data: sortable[key][0],
        key: key, // fix unselectable filters in primeng 17
      });
    }

    if (sortable.length > 5) {
      this.showMoreLink = true;
    } else {
      this.showMoreLink = false;
    }
  }

  /**
   * Set the width of the filter column. If the filter is active, set the width to 25%.
   * If the filter is collapsed, set the width to 40px.
   */
  setFilterWidth() {
    this.isActive = !this.isActive;
    if (!this.isActive) {
      this.filterMode.emit("collapsed");
    } else {
      this.filterMode.emit("normal");
    }
  }

  /**
   * Return tooltip text for given filter tree node.
   * @param filternode tree node of a filter
   * @returns tooltip text
   */
  filterTooltip(filternode: any) {
    if (filternode && filternode.label)
      return (
        filternode.label.split("-")[0] + "-" + filternode.label.split("-")[1]
      );
    else return "";
  }
}
