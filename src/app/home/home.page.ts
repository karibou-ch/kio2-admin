import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { EngineService } from '../services/engine.service';
import { canCreateShop } from '../services/acl';
import { User, Config, Shop } from 'kng2-core';

import pkg from '../../../package.json';

@Component({
  selector: 'app-home',
  templateUrl: 'home.page.html',
  styleUrls: ['home.page.scss'],
})
export class HomePage {

  VERSION = pkg.version;
  siteName: string;
  user: User;
  config: Config;

  constructor(
    public $engine: EngineService,
    private $router: Router
  ) {
    this.user = this.$engine.currentUser;
    this.config = this.$engine.currentConfig;

    this.siteName = (this.config.shared.hub && this.config.shared.hub.slug) ? (this.config.shared.hub.siteName.fr ) : 'K';
  }

  get isAdmin() {
    return this.user.isAdmin();
  }

  get canViewOrders() {
    return this.$engine.isLogistic || this.$engine.isVendor;
  }

  get canManageProducts() {
    return this.$engine.isOperator || !!this.user.shops.length;
  }

  get userCanCreateShop(): boolean {
    return canCreateShop(this.user, this.config);
  }


  doRefresh($event){
    window.location.reload();
  }

  isShopOpen(shop: Shop) {
    return (shop.status === true) && !shop.available.active;
  }

  openAnalytics(){
    this.$router.navigate(['/analytics']);
  }

  openShopper() {
    this.$router.navigate(['/shopper']);
  }

  openCustomers() {
    this.$router.navigate(['/customers']);
  }

  openCoupons() {
    this.$router.navigate(['/coupons']);
  }

  openInvoices() {
    this.$router.navigate(['/invoices']);
  }

  openProducts() {
    this.$router.navigate(['/products']);
  }

  openProfile() {
    this.$router.navigate(['/profile']);
  }

  openOrders() {
    this.$router.navigate(['/orders']);
  }

  openSubscriptions() {
    this.$router.navigate(['/subscriptions']);
  }
  openOrdersPlanning() {
    this.$router.navigate(['/orders/planning']);
  }

  openCollect() {
    this.$router.navigate(['/orders/collect']);
  }


  openVendors() {
    this.$router.navigate(['/vendors']);
  }

  openHubs() {
    this.$router.navigate(['/hubs']);
  }

  openIssue() {
    this.$router.navigate(['/issues']);
  }

  openCRM() {
    this.$router.navigate(['/crm']);
  }

  openReport() {
    this.$router.navigate(['/report']);
  }

  openShopCreate() {
    this.$router.navigate(['/vendor/create']);
  }

}
