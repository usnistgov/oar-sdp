import { Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { InfoHtmlDirective } from "./info-html.directive";
import { GoogleAnalyticsService } from "../ga-service/google-analytics.service";
import { GoogleAnalyticsServiceMock } from "../ga-service/google-analytics.service.mock";

@Component({
  standalone: true,
  imports: [InfoHtmlDirective],
  template: `<div [sdpInfoHtml]="html" sdpInfoHtmlClass="info-lead"></div>`,
  styles: [".info-lead { color: red; }"],
})
class HostComponent {
  html = "<p>One <a href='#'>link</a></p><p>Two</p>";
}

describe("InfoHtmlDirective", () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [{ provide: GoogleAnalyticsService, useClass: GoogleAnalyticsServiceMock }] });
  });

  it("inserts the HTML, adds the class to top-level paragraphs, and lets the page's CSS reach them", () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement.querySelector("div");
    // The test setup leaves out component styles, so add the style marker Angular would put here.
    const marker = "_ngcontent-test";
    host.setAttribute(marker, "");
    fixture.componentInstance.html = "<p>One <a href='#'>link</a></p><p>Two</p> ";
    fixture.detectChanges();

    const paragraphs = Array.from(host.querySelectorAll("p"));
    expect(paragraphs.map((p) => p.textContent)).toEqual(["One link", "Two"]);
    expect(paragraphs.every((p) => p.classList.contains("info-lead"))).toBe(true);
    expect(host.querySelector("a")!.classList.contains("info-lead")).toBe(false);
    expect(Array.from(host.querySelectorAll("*")).every((e) => e.hasAttribute(marker))).toBe(true);
  });
});
