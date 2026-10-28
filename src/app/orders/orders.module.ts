import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { IonicModule } from '@ionic/angular';

import { OrdersCustomerPageRoutingModule } from './orders-routing.module';

import { CalendarPageModule } from '../calendar/calendar.module';
import { CalendarPage } from '../calendar/calendar.page';

import { OrdersCustomerPage, OrdersPlanningPage } from './orders.page';
import { OrdersItemsPage, OrdersByItemsPage } from './orders-items.page';
import { OrdersCollectPage } from './orders-collect.page';
import { OrderCreatePage } from './order-create.page';
import { CustomerMessageModule } from '../customer-message/customer-message.module';
import { CustomerMessage } from '../customer-message/customer-message.page';
import { OrderNotesModule } from '../order-notes/order-notes.module';
import { OrderNotes } from '../order-notes/order-notes.page';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    CalendarPageModule,
    CustomerMessageModule,
    OrderNotesModule,
    OrdersCustomerPageRoutingModule
  ],
  entryComponents:[CustomerMessage, OrderNotes, CalendarPage, OrdersItemsPage, OrdersByItemsPage, OrdersPlanningPage],
  declarations: [OrdersCustomerPage, OrdersItemsPage, OrdersByItemsPage, OrdersPlanningPage, OrdersCollectPage, OrderCreatePage]
})
export class OrdersPageModule {}
