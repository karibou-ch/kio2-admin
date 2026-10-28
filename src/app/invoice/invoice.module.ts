import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { IonicModule } from '@ionic/angular';

import { InvoicePageRoutingModule } from './invoice-routing.module';
import { OrderNotesModule } from '../order-notes/order-notes.module';
import { OrderNotes } from '../order-notes/order-notes.page';

import { InvoicePage } from './invoice.page';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    OrderNotesModule,
    InvoicePageRoutingModule
  ],
  entryComponents: [OrderNotes],
  declarations: [InvoicePage]
})
export class InvoicePageModule {}
