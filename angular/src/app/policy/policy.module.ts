import { NgModule } from "@angular/core";
import { CommonModule } from "@angular/common";
import { PolicyComponent } from "./policy.component";
import { ImageModule } from "primeng/image";
import { BreadcrumbModule } from "primeng/breadcrumb";
@NgModule({
  imports: [CommonModule, ImageModule, BreadcrumbModule],
  declarations: [PolicyComponent],
  exports: [PolicyComponent],
})
export class PolicyModule {}
