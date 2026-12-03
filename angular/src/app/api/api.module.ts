import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiComponent } from './api.component';
import { BreadcrumbModule } from 'primeng/breadcrumb';

@NgModule({
    imports: [CommonModule, BreadcrumbModule],
    declarations: [ApiComponent],
    exports: [ApiComponent]
})

export class ApiModule { }
