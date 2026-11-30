import { ChangeDetectorRef, Component, NO_ERRORS_SCHEMA, OnDestroy, OnInit } from '@angular/core';
import { ModalDialogParams, NativeScriptCommonModule } from '@nativescript/angular';
import { finalize, Subscription } from 'rxjs';
import { EzeeOrdersService } from './ezee-orders.service';

@Component({
  standalone: true,
  selector: 'app-ezee-truck-equipment',
  imports: [NativeScriptCommonModule],
  schemas: [NO_ERRORS_SCHEMA],
  template: `
    <GridLayout rows="auto,*" class="inventory">
      <GridLayout row="0" columns="*,auto" class="inventory-header">
        <Label text="Truck Equipment" class="inventory-title" textWrap="true" verticalAlignment="middle"></Label>
        <Button col="1" text="Close" class="inventory-button" (tap)="close()"></Button>
      </GridLayout>
      <GridLayout row="1">
        <ActivityIndicator *ngIf="isLoading" [busy]="true" width="24" height="24"></ActivityIndicator>
        <StackLayout *ngIf="!isLoading && errorMessage" verticalAlignment="center">
          <Label [text]="errorMessage" textWrap="true" textAlignment="center"></Label>
          <Button text="Retry" class="inventory-button" (tap)="load()"></Button>
        </StackLayout>
        <ScrollView *ngIf="!isLoading && !errorMessage">
          <StackLayout>
            <GridLayout rows="auto,auto" columns="*,auto" class="inventory-summary">
              <Label text="Total units" class="inventory-summary-caption"></Label>
              <Label row="1" [text]="total" class="inventory-total"></Label>
              <Label col="1" rowSpan="2" text="&#xf0d1;" class="fas inventory-truck" verticalAlignment="middle"></Label>
            </GridLayout>
            <Label *ngIf="!equipment.length" text="No equipment in this truck." class="inventory-empty" textWrap="true"></Label>
            <Label *ngIf="equipment.length" text="Equipment" class="inventory-section"></Label>
            <GridLayout *ngFor="let item of equipment" columns="auto,*,auto" class="inventory-card">
              <Label text="&#xf466;" class="fas inventory-badge" verticalAlignment="middle"></Label>
              <Label col="1" [text]="item.name" class="inventory-name" textWrap="true" verticalAlignment="middle"></Label>
              <Label col="2" [text]="item.quantity" class="inventory-badge" verticalAlignment="middle"></Label>
            </GridLayout>
          </StackLayout>
        </ScrollView>
      </GridLayout>
    </GridLayout>
  `,
  styles: [`
    .inventory { padding: 18; }
    .inventory-header { margin-bottom: 16; }
    .inventory-title { font-size: 24; font-weight: bold; }
    .inventory-button { font-size: 14; font-weight: bold; min-height: 44; }
    .inventory-summary {
      background-color: #153656;
      border-radius: 18;
      padding: 18;
      margin-bottom: 18;
    }
    .inventory-summary-caption { color: #dbeafe; font-size: 14; }
    .inventory-total { color: #ffffff; font-size: 38; font-weight: bold; }
    .inventory-truck { color: #bfdbfe; font-size: 32; margin-left: 12; }
    .inventory-section { font-size: 16; font-weight: bold; margin: 0 2 10; }
    .inventory-empty { text-align: center; padding: 20 8; }
    .inventory-card {
      background-color: rgba(100, 116, 139, 0.12);
      border-radius: 12;
      min-height: 58;
      margin-bottom: 8;
      padding: 10;
    }
    .inventory-name { font-size: 15; margin: 0 10; }
    .inventory-badge {
      background-color: #dbeafe;
      color: #153656;
      border-radius: 9;
      min-width: 34;
      padding: 6 8;
      text-align: center;
      font-size: 14;
      font-weight: bold;
    }
  `],
})
export class EzeeTruckEquipmentComponent implements OnInit, OnDestroy {
  public equipment: Array<{ id: string; name: string; quantity: number }> = [];
  public total = 0;
  public isLoading = false;
  public errorMessage = '';
  private readonly subscriptions = new Subscription();

  public constructor(
    private readonly modalParams: ModalDialogParams,
    private readonly ordersService: EzeeOrdersService,
    private readonly cdr: ChangeDetectorRef,
  ) {}

  public ngOnInit(): void {
    this.load();
  }

  public ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  public load(): void {
    if (this.isLoading) {
      return;
    }
    this.isLoading = true;
    this.errorMessage = '';
    this.subscriptions.add(this.ordersService.getTruckEquipment().pipe(
      finalize(() => {
        this.isLoading = false;
        if (!this.subscriptions.closed) {
          this.cdr.markForCheck();
        }
      })
    ).subscribe({
      next: ({ data }) => {
        this.total = data.total;
        this.equipment = data.equipment;
      },
      error: (error) => {
        this.errorMessage = error?.error?.message || 'Unable to load truck equipment.';
      },
    }));
  }

  public close(): void {
    this.modalParams.closeCallback();
  }
}
