import {
  Component,
  Inject,
  OnInit,
  OnDestroy,
  Input,
  NgZone,
  ViewChild,
  ElementRef,
  Query,
  HostListener,
} from "@angular/core";
import { SelectItem } from "primeng/api";
import { DropdownModule } from "primeng/dropdown";
import { TaxonomyListService } from "../shared/taxonomy-list/index";
import { SearchfieldsListService } from "../shared/searchfields-list/index";
import { SearchService, SEARCH_SERVICE } from "../shared/search-service";
import { Router, NavigationExtras } from "@angular/router";
import * as _ from "lodash-es";
import { AppConfig, Config } from "../shared/config-service/config.service";
import { timer, Subscription } from "rxjs";
import {
  trigger,
  state,
  style,
  animate,
  transition,
} from "@angular/animations";
import { OverlayPanel } from "primeng/overlaypanel";
// MARK: 08/21/2024: Disabled for now until rework
// import { AdvSearchComponent } from "../adv-search/adv-search.component";
import { SearchQueryService } from "../shared/search-query/search-query.service";
import { Observable } from "rxjs";
import {
  SDPQuery,
  QueryRow,
  CurrentQueryInfo,
} from "../shared/search-query/query";
import { ReadVarExpr } from "@angular/compiler";
import { find } from "./autocomplete";
// import fetch from "cross-fetch";
import { MessageService } from "primeng/api";
import { SI_EXAMPLES } from "./si-examples";
import { SearchTipsComponent } from "./search-tips/search-tips.component";

@Component({
  selector: "app-search-panel",
  templateUrl: "./search-panel.component.html",
  styleUrls: ["./search-panel.component.scss"],
  providers: [MessageService],
  animations: [
    trigger("changeDivSize", [
      state(
        "initial",
        style({
          opacity: "0",
          overflow: "hidden",
          height: "0px",
        })
      ),
      state(
        "final",
        style({
          opacity: "1",
          overflow: "hidden",
          height: "*",
        })
      ),
      transition("initial=>final", animate("1000ms ease-out")),
      transition("final=>initial", animate("500ms ease-out")),
    ]),
  ],
})
export class SearchPanelComponent implements OnInit, OnDestroy {
  @Input() title: string;
  @Input() subtitle: boolean;
  @Input() helpicon: boolean = false;
  @Input() advanceLink: boolean;
  @Input() jumbotronPadding: string = "1em";
  @Input() homePage: boolean = false;
  visible: boolean = false;
  parsed_data_headers: any;
  parsed_data: string[][];
  @Input()
  set editmode(val: any) {
    this._editmode = val;
  }
  @Input()
  set setExampleState(state: string) {
    this.currentState = state;
  }

  _editmode: boolean = false;
  errorMessage: string;
  _searchValue: string = "";
  suggestedTaxonomies: string[];
  suggestedTaxonomyList: string[] = [];
  searchTaxonomyKey: string = "";
  queryAdvSearch: string = "";
  operators: SelectItem[] = [
    { label: "AND", value: "AND" },
    { label: "OR", value: "OR" },
  ];
  SDPAPI: string = "";
  imageURL: string = "";
  mobHeight: number;
  mobWidth: number;
  placeholder: string = "Search...";
  searchBottonWith: string = "10%";
  breadcrumb_top: string = "6em";
  placeHolderText: string[] = [
    "Artificial Intelligence",
    "Kinetics database",
    "Gallium",
    '"SRD 101"',
    "XPDB",
    "Interatomic Potentials",
  ];
  // SI search mode: users type plain English instead of keyword syntax.
  // aiMode is the switch (used by the next submitted search); resultsAiMode
  // is the mode of the results on screen, taken from the URL.
  aiMode: boolean = false;
  resultsAiMode: boolean = false;
  // Results page: whether every "Understood as" chip is shown
  siChipsOpen = false;
  private static readonly SI_MAX_CHIPS = 3;
  aiPlaceHolderText: string[] = SI_EXAMPLES.map((e) => e.query);
  // nl2filter info of the latest SI search ({fallback, interpretation})
  aiNlInfo: any = null;
  private readonly aiFallbackMessages: { [key: string]: string } = {
    disabled:
      "SI search is temporarily unavailable — showing standard results for your words.",
    budget_exceeded:
      "SI search is temporarily unavailable — showing standard results for your words.",
    llm_unavailable:
      "SI search is temporarily unavailable — showing standard results for your words.",
    rate_limited:
      "SI search is busy right now — showing standard results for your words.",
    invalid_json:
      "We couldn't interpret that sentence — showing standard results for your words.",
    no_results:
      "No records matched that interpretation — showing standard results for your words.",
  };
  private aiModeSub: Subscription;
  private resultsAiModeSub: Subscription;
  private aiNlInfoSub: Subscription;
  private placeholderSub: Subscription;
  inputStyle = {};
  fields: SelectItem[];
  currentState = "initial";
  showDropdown: boolean = true;
  currentFieldValue: string; //To temporarily hold user selected field value
  inputValueMissing: boolean = false;
  examples = [
    { field: "contactPoint.fn", example: "Levine" },
    { field: "doi", example: "10.18434/M3TH4R" },
    { field: "ediid", example: "54AE54FB37AC022DE0531A570681D4291851" },
    { field: "contactPoint.hasEmail", example: "richard.ricker@nist.gov" },
    { field: "@type", example: "Concept" },
    {
      field: "components.filepath",
      example: "Dataset_UrbanDustOpticalProperties.zip",
    },
    { field: "landingPage", example: "http://www.ctcms.nist.gov/oof/" },
  ];
  observableFields: Observable<SelectItem[]>;
  queryStringError: boolean = false;
  queryStringErrorMessage: string = "";
  DEFAULT_SEARCHBOX_WIDTH: number = 500;
  searchTextWidth: number = 500;
  backgroundPosition: string = "63%";
  // Enhanced Search Variables
  enhancedSearchButtonColor: string = "gray";

  @ViewChild("field") fieldElement: ElementRef;
  @ViewChild(SearchTipsComponent) searchTips: SearchTipsComponent;
  @ViewChild("field2") queryName: ElementRef;

  // injected as ViewChilds so that this class can call its public functions
  // MARK: 08/21/2024: Disabled for now until rework
  // @ViewChild(AdvSearchComponent)
  // private advSearchComp: AdvSearchComponent;

  get searchValue(): string {
    return this._searchValue;
  }

  set searchValue(searchValue: string) {
    this._searchValue = searchValue;
  }

  /**
   * Create an instance of services for Home
   */
  constructor(
    @Inject(SEARCH_SERVICE) private searchService: SearchService,
    public taxonomyListService: TaxonomyListService,
    public searchFieldsListService: SearchfieldsListService,
    public searchQueryService: SearchQueryService,
    public ngZone: NgZone,
    private router: Router,
    private elementRef: ElementRef,
    private messageService: MessageService,
    private appConfig: AppConfig
  ) {
    var ts = new Date();
    this.suggestedTaxonomies = [];

    this.mobHeight = window.innerHeight;
    this.mobWidth = window.innerWidth;

    // Watch fields
    this.searchFieldsListService.watchFields().subscribe((fields) => {
      this.fields = fields;
    });
  }

  /**
   *
   */
  ngOnInit() {
    window.onresize = (e) => {
      this.ngZone.run(() => {
        this.mobWidth = window.innerWidth;
        this.mobHeight = window.innerHeight;
        this.onWindowResize();
      });
    };

    this.searchService._watchQueryValue((queryObj) => {
      if (
        queryObj &&
        queryObj.queryString &&
        queryObj.queryString.trim() != ""
      ) {
        this.searchValue = queryObj.queryString;
      } else {
        this.searchValue = "";
      }
    });

    // "View Examples" elsewhere on the page opens the Search tips popup
    this.searchQueryService._watchShowExamples((showExample) => {
      if (!showExample) return;
      this.searchQueryService.setShowExamples(false);
      setTimeout(() => this.searchTips?.open());
    });

    // Init search box size and breadcrumb position
    this.onWindowResize();
    var i = 0;
    this.aiModeSub = this.searchQueryService._watchAiMode((enabled: boolean) => {
      this.aiMode = enabled;
      i = 0;
      this.placeholder = this.currentPlaceholders[0];
    });
    this.resultsAiModeSub = this.searchQueryService._watchResultsAiMode(
      (enabled: boolean) => (this.resultsAiMode = enabled)
    );
    this.aiNlInfoSub = this.searchService
      .watchNlSearchInfo()
      .subscribe((info) => {
        this.aiNlInfo = info;
        // Each new interpretation starts folded
        this.siChipsOpen = false;
      });
    const source = timer(1000, 2000);
    this.placeholderSub = source.subscribe(() => {
      const list = this.currentPlaceholders;
      i = (i + 1) % list.length;
      this.placeholder = list[i];
    });

    this.appConfig.getConfig().subscribe((conf) => {
      this.SDPAPI = conf.SDPAPI;
      this.imageURL = this.SDPAPI + "assets/images/ngi-background.png";
    });

    this.getTaxonomySuggestions();
  }

  ngOnDestroy() {
    this.aiModeSub?.unsubscribe();
    this.resultsAiModeSub?.unsubscribe();
    this.aiNlInfoSub?.unsubscribe();
    this.placeholderSub?.unsubscribe();
  }

  /**
   * Validated label/value pairs describing how SI understood the sentence.
   * Rendered as plain text only.
   */
  get aiInterpretation(): {
    label: string;
    key: string;
    value: string;
    overridden: boolean;
    secondary: boolean;
    ignored: boolean;
  }[] {
    const items = this.aiNlInfo?.interpretation;
    if (!Array.isArray(items)) return [];
    return items
      .filter((item) => item && item.label && item.value)
      .map((item) => {
        const label = String(item.label);
        // Terms that matched nothing and were left out of the search
        const ignored = /^ignored\b/i.test(label);
        return {
          label,
          key: ignored ? "Ignored" : label,
          value: String(item.value),
          overridden: item.overridden === true,
          // "Also matching ..." / "Also searched as" entries only widen the search; they can wait behind "+N more"
          secondary: /^also\b/i.test(label),
          ignored,
        };
      });
  }

  /** Tooltip explaining the hovered or focused chip, positioned under it. */
  chipTip: { title: string; text: string; left: number; top: number } | null = null;

  /**
   * Plain-language explanation of what a chip did to the search. Known labels
   * get a specific sentence; anything new from the backend gets a generic one.
   */
  chipHint(item: {
    label: string;
    value: string;
    overridden: boolean;
    secondary: boolean;
    ignored: boolean;
  }): string {
    const v = `“${item.value}”`;
    if (item.overridden)
      return `You picked a filter that replaces ${v}, so your filter is used instead.`;
    if (item.ignored)
      return `No records matched ${v} together with the rest of your request, so SI left it out. The results come from your other terms; rephrase if ${v} is essential.`;
    if (/^also searched as\b/i.test(item.label))
      return `SI also looked for other names of the same thing (${item.value}), so records that use those names are included too.`;
    if (item.secondary)
      return `SI widened the search to also match ${v}, so closely related records are included.`;
    const label = item.label.toLowerCase();
    if (/topic/.test(label))
      return `SI read your request as being about ${v}, so results are limited to records on that topic.`;
    if (/keyword/.test(label))
      return `Results must mention ${v} in their keywords or text.`;
    if (/collection/.test(label))
      return `Results are limited to records in the ${v} collection.`;
    if (/author|contact|person|people/.test(label))
      return `Results are limited to records by or about ${v}.`;
    if (/type|kind|resource/.test(label))
      return `Results are limited to this kind of resource: ${v}.`;
    if (/publish|year|date|since|before|after|issued|modified/.test(label))
      return `Results are limited to records dated ${item.value}.`;
    if (/sort|order/.test(label))
      return `Results are ordered ${item.value}.`;
    return `SI turned part of your request into this condition (${item.label}: ${item.value}); results must match it.`;
  }

  /** Keep chip elements across change detection so hover and focus survive. */
  trackChip = (_: number, item: { label: string; value: string }) =>
    item.label + "\u0000" + item.value;

  showChipTip(event: Event, item: any): void {
    const el = event.currentTarget as HTMLElement;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const width = 300;
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    this.chipTip = {
      title: item.ignored ? "Left out of the search" : item.label,
      text: this.chipHint(item),
      left,
      top: rect.bottom + 8,
    };
  }

  hideChipTip(): void {
    this.chipTip = null;
  }

  @HostListener("window:scroll")
  onWindowScrollHideTip(): void {
    if (this.chipTip) this.chipTip = null;
  }

  /**
   * The chips shown on the folded line: the main ones, at most SI_MAX_CHIPS,
   * plus every ignored term, since those explain why the results look as they do.
   */
  get aiPrimaryInterpretation() {
    const items = this.aiInterpretation;
    return [
      ...items
        .filter((item) => !item.secondary && !item.ignored)
        .slice(0, SearchPanelComponent.SI_MAX_CHIPS),
      ...items.filter((item) => item.ignored),
    ];
  }

  get aiHiddenCount(): number {
    return this.aiInterpretation.length - this.aiPrimaryInterpretation.length;
  }

  /**
   * Friendly message when the backend fell back to full-text search.
   * The raw fallback code is never displayed.
   */
  get aiFallbackMessage(): string {
    const fallback = this.aiNlInfo?.fallback;
    if (!fallback) return "";
    return (
      this.aiFallbackMessages[fallback] ||
      "Showing standard results for your words."
    );
  }

  /**
   * What the line under the search bar says on the results page, or null to
   * hide it. A switch that disagrees with the results on screen applies to
   * the next search, so the line says how to apply it.
   */
  get siRowState():
    | "apply-si"
    | "apply-keyword"
    | "idle"
    | "pending"
    | "interpreted"
    | "fallback"
    | "keyword-syntax"
    | null {
    if (this.homePage) return null;
    if (this.aiMode !== this.resultsAiMode)
      return this.aiMode ? "apply-si" : "apply-keyword";
    if (!this.resultsAiMode) return null;
    const info = this.aiNlInfo;
    if (!info) return "idle";
    if (info.pending) return "pending";
    if (info.keywordSyntax) return "keyword-syntax";
    if (this.aiFallbackMessage) return "fallback";
    if (this.aiInterpretation.length) return "interpreted";
    return "idle";
  }

  get currentPlaceholders(): string[] {
    return this.aiMode ? this.aiPlaceHolderText : this.placeHolderText;
  }

  toggleAiMode() {
    this.searchQueryService.setAiMode(!this.aiMode);
    document.getElementById("searchinput")?.focus();
  }

  useKeywordSearch() {
    if (this.aiMode) this.toggleAiMode();
  }

  onAiToggleKeydown(event: KeyboardEvent) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      this.toggleAiMode();
    }
  }

  /**
   * When search value changed, convert it to query object and set current query
   * so it can show up in the adv search page
   */
  onSearchValueChange() {
    let query: SDPQuery = this.searchQueryService.buildQueryFromString(
      this.searchValue,
      null,
      this.fields
    );
    query.queryName = this.searchQueryService.getUniqueQueryName();

    if (!_.isEmpty(query)) {
      this.searchQueryService.saveCurrentQueryInfo(
        new CurrentQueryInfo(query, -1, true)
      );
    }

    // this.getTextWidth();
  }

  /**
   * When window resized, we need to resize the search text box and reposition breadcrumb accordingly
   * When top menu bar collapse, we want to place breadcrumb inside the top menu bar
   */
  onWindowResize() {
    if (this.mobWidth > 461) {
      this.searchBottonWith = "10%";
      this.searchTextWidth = 500;
    } else {
      this.searchBottonWith = "100%";
      this.searchTextWidth = 50;
    }

    if (this.mobWidth > 750) {
      this.breadcrumb_top = "6em";
    } else {
      this.breadcrumb_top = "3.5em";
    }
  }

  /**
   *  Clear the search text box
   */
  clearText() {
    var field = <HTMLInputElement>document.getElementById("searchinput");

    if (!Boolean(this._searchValue.trim())) {
      field.value = " ";
    }
  }

  /**
   * Add place holder
   */
  addPlaceholder() {
    var field = <HTMLInputElement>document.getElementById("searchinput");

    if (!Boolean(this._searchValue)) {
      field.value = "";
    }
  }

  /**
   * Get Taxonomy Suggestions
   */
  getTaxonomySuggestions() {
    fetch("assets/autocomplete/parmenides_terms.csv")
      .then((response) => response.text())
      .then((data) => {
        var parsed_data = data.split("\r\n");
        this.parsed_data = [];
        parsed_data.forEach((row) => {
          if (row) {
            this.parsed_data.push(row.split(","));
          }
        });
        this.parsed_data_headers = this.parsed_data.splice(0, 1)[0];
      });
  }

  /**
   * Filter keywords for suggestive search
   * @param event
   */
  filterTaxonomies(event: any) {
    let suggTaxonomy = event.query;
    this.suggestedTaxonomyList = [];

    // Plain English queries are not matched against the keyword taxonomy
    if (this.aiMode) {
      return;
    }

    // Check if the query looks like an advanced query
    const hasAdvancedSyntax = /[=:]|AND|OR/i.test(suggTaxonomy);

    if (hasAdvancedSyntax) {
      // Don't show autocomplete for advanced queries
      return;
    }

    find(suggTaxonomy, this.parsed_data, this.parsed_data_headers).forEach(
      (element) => {
        this.suggestedTaxonomyList.push(element[0]);
      }
    );
    // this.getTextWidth();
  }
  /**
   * Get the empty message for the suggestive search
   */
  getEmptyMessage(): string {
    if (this.aiMode) return "";
    const hasAdvancedSyntax = /[=:]|AND|OR/i.test(this.searchValue || "");
    return hasAdvancedSyntax ? "" : "No suggestions found";
  }

  /**
   * Control whether to show the empty message
   */
  shouldShowEmptyMessage(): boolean {
    if (this.aiMode) return false;
    const hasAdvancedSyntax = /[=:]|AND|OR/i.test(this.searchValue || "");
    return !hasAdvancedSyntax && this.suggestedTaxonomyList.length === 0;
  }

  onEnter(event: KeyboardEvent) {
    // Prevent the default behavior of selecting the first option
    console.log("onEnter");
    event.preventDefault();
    event.stopPropagation();

    // Proceed with search or other actions using the current input value
    this.search(this.searchValue, this.searchTaxonomyKey);
  }

  /**
   *  Clear the search text box
   */
  selectAll() {
    var field = <HTMLInputElement>document.getElementById("searchinput");

    field.select();
  }

  /**
   * Set the search parameters and redirect to search page
   * @param searchValue
   * @param searchTaxonomyKey
   */
  search(searchValue: string, searchTaxonomyKey: string) {
    this.searchTaxonomyKey = searchTaxonomyKey;

    this.searchService.search(searchValue, this.router.url);
  }

  /**
   * Pass Search example popup value to home screen
   * @param popupValue
   */
  setSearchValue(popupValue: string) {
    this._searchValue = popupValue;
    this.onSearchValueChange();
  }

  /**
   * Prefill the search box with an example picked from the search tips
   */
  useTipExample(example: string) {
    this.setSearchValue(example);
    setTimeout(() => document.getElementById("searchinput")?.focus());
  }

  /**
   * Apeend text to the search box
   * @param field - text to be appended
   * @param op - operator (usually "=")
   * @param overlaypanel - the overlaypanel that is calling. It will be closed after this operation.
   */
  addKeyValuePairToSearchBox(
    event: any,
    field: string,
    overlay1: OverlayPanel,
    overlay2: OverlayPanel
  ) {
    this.currentFieldValue = field;

    overlay2.show(event);
  }

  /**
   * Process input value (popup input dialog)
   * @param inputValue
   * @param overlaypanel
   */
  processInputValue(inputValue: string, overlaypanel: OverlayPanel) {
    let lQueryConstrain: string;
    let lInputValue = inputValue;

    //If input value is empty, display message. Otherwise append the whole constrain to the search box
    if (
      lInputValue == null ||
      lInputValue == undefined ||
      lInputValue.trim() == ""
    ) {
      this.inputValueMissing = true;
    } else {
      this.inputValueMissing = false;

      // Strip quotes
      lInputValue = lInputValue.replace(new RegExp('"', "g"), "");

      if (lInputValue.indexOf(" ") > 0) {
        lInputValue = '"' + lInputValue + '"';
      }

      if (this.currentFieldValue == "searchphrase") {
        lQueryConstrain = lInputValue;
      } else {
        lQueryConstrain = this.currentFieldValue + "=" + lInputValue;
      }

      if (this.searchValue.substr(this.searchValue.length - 1) == " ")
        this.searchValue += lQueryConstrain;
      else {
        if (this.searchValue.substr(this.searchValue.length - 1) == "=") {
          this.searchValue += lQueryConstrain;
        } else {
          this.searchValue += " " + lQueryConstrain;
        }
      }

      this.onSearchValueChange();
      // this.searchQueryService.validateQueryString(this.searchValue);

      if (overlaypanel) overlaypanel.hide();
    }
  }

  /**
   * Apeend text to the search box
   * @param field - text to be appended
   * @param op - operator (usually "=")
   * @param overlaypanel - the overlaypanel that is calling. It will be closed after this operation.
   */
  appendToSearchBox(field: string, op?: string, overlaypanel?: OverlayPanel) {
    // Strip quotes
    field = field.replace(new RegExp('"', "g"), "");

    if (field.indexOf(" ") > 0) {
      field = '"' + field + '"';
    }
    if (this.searchValue.substr(this.searchValue.length - 1) == " ")
      this.searchValue += field;
    else {
      if (this.searchValue.substr(this.searchValue.length - 1) == "=") {
        this.searchValue += field;
      } else {
        this.searchValue += " " + field;
      }
    }

    if (op) this.searchValue = this.searchValue.trim() + op;

    this.onSearchValueChange();

    if (overlaypanel) overlaypanel.hide();
    field = "";
  }

  /**
   * Popup dialog
   * @param event
   * @param overlaypanel - which overlay to popup
   */
  showPopupDialog(event, overlaypanel: OverlayPanel) {
    overlaypanel.toggle(event);

    setTimeout(() => {
      this.fieldElement.nativeElement.focus();
    }, 0);
  }

  /**
   * This is for the case when user right click on the search text box. An overlay panel with field value
   * will popup. This function returns overlay panel style based on the screen size.
   */
  overlayStyle() {
    if (this.mobWidth > 461) {
      return { position: "related", left: "50%", "max-width": "800px" };
    } else {
      return { position: "related", left: "50%", "max-width": "400px" };
    }
  }

  /**
   * Return search button class based on screen width
   */
  getSearchBtnClass() {
    if (this.mobWidth > 461) {
      return "bigSearchButton";
    } else {
      return "full-width";
    }
  }

  /**
   * Popup dialog to show query name entry
   * @param event
   * @param overlaypanel
   */
  showQueryNameDialog(event, overlaypanel: OverlayPanel) {
    overlaypanel.toggle(event);

    setTimeout(() => {
      this.queryName.nativeElement.focus();
    }, 0);
  }

  /**
   * Save the query string in the search box into query array
   * This will remote execute the save query function in adv-search component
   * @param queryName
   * @param overlaypanel
   */
  saveAdvQuery(queryName: string, overlaypanel: OverlayPanel) {
    if (queryName) {
      this.queryStringErrorMessage =
        this.searchQueryService.validateQueryString(this.searchValue);

      if (this.queryStringErrorMessage != "") this.queryStringError = true;

      this.searchQueryService.saveAdvQueryFromString(
        this.searchValue,
        queryName,
        this.fields
      );
    } else alert("Query name is required.");

    overlaypanel.hide();
  }

  /**
   * Return examples based on currentFieldValue
   */
  getExample() {
    let example = this.examples.filter(
      (ex) => ex.field == this.currentFieldValue
    );
    if (example.length > 0) return example[0].example;
    else return "physics";
  }

  // MARK: 08/21/2024 disabled for now since moving to PrimeNG
  // getTextWidth() {
  //   if (this.mobWidth > 461) {
  //     var test = document.getElementById("autocompleteText");

  //     this.searchTextWidth =
  //       test.clientWidth + 1 < 500
  //         ? 500
  //         : test.clientWidth + 1 > 700
  //         ? 700
  //         : test.clientWidth + 1;
  //   }
  // }

  /**
   * Clear the search box text and reset default value
   */
  clearSearchBox() {
    this.searchValue = "";
    this.queryStringError = false;
    this.searchTextWidth = this.DEFAULT_SEARCHBOX_WIDTH;
  }
  /**
   * Toggle the enhanced search by clicking the button
   */
  toggleEnhancedSearch() {
    this.enhancedSearchButtonColor =
      this.enhancedSearchButtonColor === "gray" ? "#2c539e" : "gray";

    const isEnhancedSearch = this.enhancedSearchButtonColor === "#2c539e";
    const message = isEnhancedSearch
      ? "You can now search across all NIST data sources."
      : "Search is now limited to the current data portal.";
    const severity = isEnhancedSearch ? "success" : "warn";

    this.messageService.add({
      severity: severity,
      summary: "Enhanced Search",
      detail: message,
    });
  }
  showDialog() {
    this.visible = true;
  }
}
