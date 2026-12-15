import { NgModule } from "@angular/core";
import { CommonModule } from "@angular/common";
import { PolicyComponent } from "./policy.component";
import { ImageModule } from "primeng/image";
import { BreadcrumbModule } from "primeng/breadcrumb";
import { InfoHtmlDirective } from "../shared/info-page/info-html.directive";
@NgModule({
  imports: [CommonModule, ImageModule, BreadcrumbModule, InfoHtmlDirective],
  declarations: [PolicyComponent],
  exports: [PolicyComponent],
})
export class PolicyModule {}
