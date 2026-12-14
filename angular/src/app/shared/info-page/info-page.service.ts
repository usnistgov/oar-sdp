import { Injectable } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { Observable, map } from "rxjs";
import { InfoPageContent, InfoPageFile, buildInfoPage } from "./info-page-content";

/**
 * Loads a page's text from assets/site-constants/pages/<name>.json. The files ship with the app, and
 * a deployment can replace that folder (like announcements.json) to change the text without a rebuild.
 */
@Injectable({ providedIn: "root" })
export class InfoPageService {
  constructor(private http: HttpClient) {}

  load(name: string): Observable<InfoPageContent> {
    return this.http.get<InfoPageFile>(`assets/site-constants/pages/${name}.json`).pipe(map(buildInfoPage));
  }
}
