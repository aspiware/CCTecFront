import { ChangeDetectorRef, Component, NO_ERRORS_SCHEMA, OnDestroy, OnInit } from '@angular/core';
import { ModalDialogParams, NativeScriptCommonModule } from '@nativescript/angular';
import { Application, alert } from '@nativescript/core';
import { finalize, Subscription } from 'rxjs';
import { EzeeTruckEquipmentDetail, EzeeTruckEquipmentGroup, EzeeTruckEquipmentUnit } from './ezee-order.model';
import { EzeeOrdersService } from './ezee-orders.service';

@Component({
  standalone: true,
  selector: 'app-ezee-truck-equipment',
  imports: [NativeScriptCommonModule],
  schemas: [NO_ERRORS_SCHEMA],
  template: `
    <ModalStack dismissEnabled="true" [class]="isDarkTheme ? 'photos-modal' : 'photos-modal photos-light'">
    <GridLayout rows="auto,*" [class]="isDarkTheme ? 'photos-page' : 'photos-page photos-light'">
      <GridLayout row="0" columns="auto,*" class="photos-header">
        <Button col="0" text="&#xf00d;" class="fas close-button" accessibilityLabel="Close Truck Equipment"
          verticalAlignment="center" (tap)="close()"></Button>
        <Label col="1" text="Truck Equipment" class="photos-title" marginLeft="10" textAlignment="right" verticalAlignment="center"></Label>
      </GridLayout>
      <GridLayout row="1" class="inventory">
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
            <StackLayout *ngFor="let item of equipment">
            <GridLayout columns="auto,*,auto,auto" class="inventory-card" (tap)="toggleGroup(item.id)">
              <Label text="&#xf466;" class="fas inventory-badge" verticalAlignment="middle"></Label>
              <Label col="1" [text]="equipmentLabel(item.name)"
                class="inventory-name" textWrap="true" verticalAlignment="middle"></Label>
              <Label col="2" [text]="item.quantity" class="inventory-badge" verticalAlignment="middle"></Label>
              <Label col="3" class="fas inventory-name" verticalAlignment="middle"
                [text]="expandedGroupId === item.id ? '&#xf077;' : '&#xf078;'"></Label>
            </GridLayout>
              <StackLayout *ngIf="expandedGroupId === item.id">
                <StackLayout *ngFor="let unit of item.units" class="inventory-unit"
                  accessibilityRole="button" (tap)="showDetail(item, unit)">
                  <Label [text]="unit.brand || (item.id === '650' ? 'Router' : item.name)"
                    fontWeight="bold" textWrap="true"></Label>
                  <Label [text]="unit.id === loadingUnitId ? 'Loading…' : (unit.serial ? unit.id + ' · ' + unit.serial : unit.id)"
                    textWrap="true" fontSize="13"></Label>
                </StackLayout>
              </StackLayout>
            </StackLayout>
          </StackLayout>
        </ScrollView>
      </GridLayout>
    </GridLayout>
    </ModalStack>
  `,
  styleUrl: './ezee-order-photos.component.scss',
  styles: [`
    .inventory { padding: 18; }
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
    .inventory-unit {
      padding: 10 12;
      margin: 0 0 6 12;
      min-height: 44;
      border-radius: 8;
      background-color: rgba(100, 116, 139, 0.08);
    }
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
  public readonly isDarkTheme = Application.systemAppearance() === 'dark';
  public equipment: EzeeTruckEquipmentGroup[] = [];
  public expandedGroupId?: string;
  public loadingUnitId?: string;
  private readonly unitDetails = new Map<EzeeTruckEquipmentUnit, EzeeTruckEquipmentDetail>();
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

  public toggleGroup(id: string): void {
    this.expandedGroupId = this.expandedGroupId === id ? undefined : id;
  }

  public showDetail(group: EzeeTruckEquipmentGroup, unit: EzeeTruckEquipmentUnit): void {
    if (this.loadingUnitId) {
      return;
    }
    const detail = this.unitDetails.get(unit);
    if (detail) {
      this.openDetail(detail);
      return;
    }
    this.loadingUnitId = unit.id;
    this.subscriptions.add(this.ordersService.getTruckEquipmentDetail(group.id, unit.id).pipe(
      finalize(() => {
        this.loadingUnitId = undefined;
        if (!this.subscriptions.closed) {
          this.cdr.markForCheck();
        }
      })
    ).subscribe({
      next: ({ data }) => {
        this.unitDetails.set(unit, data);
        this.openDetail(data);
      },
      error: (error) => void alert({
        title: 'Equipment Details',
        message: error?.error?.message || 'Unable to load equipment details.',
        okButtonText: 'OK',
      }),
    }));
  }

  private openDetail(data: EzeeTruckEquipmentDetail): void {
    const fields = [
      ['ID', data.id],
      ['Serial', data.serial],
      ['MAC', data.mac],
      ['Model', data.model],
      ['Manufacturer', data.manufacturer],
      ['Head End', data.headEnd],
    ];
    void alert({
      title: 'Equipment Details',
      message: fields.filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`).join('\n'),
      okButtonText: 'OK',
    });
  }

  public equipmentLabel(name: string): string {
    switch (name.trim().toLowerCase()) {
      case 'ip device':
        return `${name} (Routers)`;
      case 'onu':
        return `${name} (Modems)`;
      default:
        return name;
    }
  }
}
