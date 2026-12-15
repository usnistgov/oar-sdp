import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';
import { ResultsComponent } from './results.component';
import { TreeModule } from 'primeng/tree';
import { AutoCompleteModule } from 'primeng/autocomplete';
import { CheckboxModule } from 'primeng/checkbox';
import { DropdownModule } from 'primeng/dropdown';
import { MockModule } from '../../mock.module';
import { FormsModule } from '@angular/forms';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { ToastrModule } from 'ngx-toastr';
import { PaginationComponent } from '../pagination/pagination.component';
import { OverlayPanel } from 'primeng/overlaypanel';
import { GoogleAnalyticsService } from "../../shared/ga-service/google-analytics.service";
import { GoogleAnalyticsServiceMock } from "../../shared/ga-service/google-analytics.service.mock";
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ReadMoreKeywordsComponent } from '../search.readmorekeywords';
import { ReadMoreDescriptionComponent } from '../search.readmoredescription';
import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { SEARCH_SERVICE } from '../../shared/search-service';

describe('ResultsComponent', () => {
  let component: ResultsComponent;
  let fixture: ComponentFixture<ResultsComponent>;

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
    declarations: [
        ResultsComponent,
        PaginationComponent,
        OverlayPanel,
        ReadMoreKeywordsComponent,
        ReadMoreDescriptionComponent
    ],
    schemas: [NO_ERRORS_SCHEMA],
    imports: [TreeModule,
        AutoCompleteModule,
        MockModule,
        FormsModule,
        RouterTestingModule,
        CheckboxModule,
        DropdownModule,
        ToastrModule.forRoot()],
    providers: [
        { provide: GoogleAnalyticsService, useClass: GoogleAnalyticsServiceMock },
        provideHttpClient(withInterceptorsFromDi()),
        provideHttpClientTesting()
    ]
})
    .compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(ResultsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('SI "Try instead" suggestions', () => {
    const noResults = (suggestions: any[]) => ({ fallback: 'no_results', interpretation: [], suggestions });

    it('keeps at most three, in order, grouped by the word they replace', () => {
      expect(ResultsComponent.groupSuggestions(noResults([
        { replaces: 'polyamide-12', term: 'polyamide', count: 2 },
        { replaces: 'qubit', term: 'quantum', count: 40 },
        { replaces: 'polyamide-12', term: 'polymer', count: 96 },
        { replaces: 'qubit', term: 'quantum bit', count: 3 },
      ]))).toEqual([
        { replaces: 'polyamide-12', items: [{ term: 'polyamide', count: 2 }, { term: 'polymer', count: 96 }] },
        { replaces: 'qubit', items: [{ term: 'quantum', count: 40 }] },
      ]);
    });

    it('shows nothing unless the fallback is no_results', () => {
      const s = [{ replaces: 'x', term: 'y', count: 1 }];
      for (const fallback of [null, 'disabled', 'rate_limited', 'budget_exceeded', 'llm_unavailable', 'invalid_json']) {
        expect(ResultsComponent.groupSuggestions({ fallback, suggestions: s })).toEqual([]);
      }
      expect(ResultsComponent.groupSuggestions(noResults([]))).toEqual([]);
      expect(ResultsComponent.groupSuggestions(null)).toEqual([]);
    });

    it('swaps the replaced word case-insensitively, or searches the term alone', () => {
      expect(ResultsComponent.suggestedQuery('give me all the data related to Polyamide-12', 'polyamide-12', 'polyamide'))
        .toBe('give me all the data related to polyamide');
      expect(ResultsComponent.suggestedQuery('nylon parts', 'polyamide-12', 'polyamide')).toBe('polyamide');
    });

    it('runs a fresh SI search for the suggestion from a labelled button', () => {
      const service: any = TestBed.inject(SEARCH_SERVICE as any);
      const search = jest.spyOn(service, 'search').mockImplementation(() => {});
      const setFilter = jest.spyOn(service, 'setFilterString');
      component.searchValue = 'give me all the data related to polyamide-12';
      component.resultStatus = component.RESULT_STATUS.success;
      component.suggestionGroups = ResultsComponent.groupSuggestions(
        noResults([{ replaces: 'polyamide-12', term: 'polyamide', count: 2 }])
      );
      fixture.detectChanges();

      const button: HTMLButtonElement = fixture.nativeElement.querySelector('.si-suggestion');
      expect(button.getAttribute('aria-label')).toBe('Search for polyamide, 2 records');
      button.click();

      expect(component.searchQueryService.getAiMode()).toBe(true);
      expect(setFilter).toHaveBeenCalledWith('NoFilter');
      expect(search).toHaveBeenCalledWith('give me all the data related to polyamide');
    });
  });

  it('searches the same text again, unfiltered, when the search is re-submitted', () => {
    const service: any = TestBed.inject(SEARCH_SERVICE as any);
    component.searchValue = 'entropy';
    component.currentFilter = '@type=SRD';
    service.setFilterString('@type=SRD');
    const searchPhrase = jest.spyOn(service, 'searchPhrase');

    service.searchRerun$.next();

    // Exactly one request: clearing the filter must not start a second search
    expect(searchPhrase).toHaveBeenCalledTimes(1);
    const [query, , , page, , , filter] = searchPhrase.mock.calls[0] as any[];
    expect(query.freeText).toBe('entropy');
    expect(page).toBe(1);
    expect(filter).toBe('NoFilter');
    expect(service.filterString.getValue()).toBe('NoFilter');
  });
});