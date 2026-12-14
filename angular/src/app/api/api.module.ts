import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiComponent } from './api.component';
import { BreadcrumbModule } from 'primeng/breadcrumb';
import { InfoHtmlDirective } from "../shared/info-page/info-html.directive";

@NgModule({
    imports: [CommonModule, BreadcrumbModule, InfoHtmlDirective],
    declarations: [ApiComponent],
    exports: [ApiComponent]
})

export class ApiModule { }
