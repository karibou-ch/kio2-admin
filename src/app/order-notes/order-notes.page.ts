import { Component, Input, OnInit } from '@angular/core';
import { Order, OrderItem } from 'kng2-core';
import { PopoverController } from '@ionic/angular';

export type OrderNoteField = 'shipping.note' | 'shipping.privateNote' | 'billNote' | 'item.note' | 'fulfillment.note';

export interface OrderNotesResult {
  note?: string;
  privateNote?: string;
  billNote?: string;
  itemNote?: string;
  fulfillmentNote?: string;
}

@Component({
  selector: 'kio-order-notes',
  templateUrl: './order-notes.page.html',
  styleUrls: ['./order-notes.page.scss'],
})
export class OrderNotes implements OnInit {

  @Input() order: Order;
  @Input() item: OrderItem;
  @Input() fields: OrderNoteField[] = [];

  note = '';
  privateNote = '';
  billNote = '';
  itemNote = '';
  fulfillmentNote = '';

  private initial = {
    note: '',
    privateNote: '',
    billNote: '',
    itemNote: '',
    fulfillmentNote: ''
  };

  constructor(
    private $popup: PopoverController
  ) {}

  ngOnInit() {
    this.note = this.order && this.order.shipping && this.order.shipping.note || '';
    this.privateNote = this.order && this.order.shipping && this.order.shipping.privateNote || '';
    this.billNote = this.order && this.order.customer && this.order.customer.billNote || '';
    this.itemNote = this.item && this.item.note || '';
    this.fulfillmentNote = this.item && this.item.fulfillment && this.item.fulfillment.note || '';
    this.initial = {
      note: this.note,
      privateNote: this.privateNote,
      billNote: this.billNote,
      itemNote: this.itemNote,
      fulfillmentNote: this.fulfillmentNote
    };
  }

  shows(field: OrderNoteField) {
    return this.fields.indexOf(field) !== -1;
  }

  onClose() {
    this.$popup.dismiss();
  }

  onSave() {
    const data: OrderNotesResult = {};
    if (this.shows('shipping.note') && this.note !== this.initial.note) {
      data.note = this.note;
    }
    if (this.shows('shipping.privateNote') && this.privateNote !== this.initial.privateNote) {
      data.privateNote = this.privateNote;
    }
    if (this.shows('billNote') && this.billNote !== this.initial.billNote) {
      data.billNote = this.billNote;
    }
    if (this.shows('item.note') && this.itemNote && this.itemNote !== this.initial.itemNote) {
      data.itemNote = this.itemNote;
    }
    if (this.shows('fulfillment.note') && this.fulfillmentNote && this.fulfillmentNote !== this.initial.fulfillmentNote) {
      data.fulfillmentNote = this.fulfillmentNote;
    }
    if (!Object.keys(data).length) {
      this.$popup.dismiss();
      return;
    }
    this.$popup.dismiss(data);
  }
}
