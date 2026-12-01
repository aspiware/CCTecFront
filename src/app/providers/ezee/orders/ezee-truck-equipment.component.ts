import { ChangeDetectorRef, Component, NO_ERRORS_SCHEMA, OnDestroy, OnInit, ViewContainerRef } from '@angular/core';
import { ModalDialogParams, ModalDialogService, NativeScriptCommonModule } from '@nativescript/angular';
import { Application, Utils, alert } from '@nativescript/core';
import { finalize, Subscription } from 'rxjs';
import { EzeeTruckEquipmentDetail, EzeeTruckEquipmentGroup, EzeeTruckEquipmentUnit } from './ezee-order.model';
import { EzeeOrdersService } from './ezee-orders.service';
import { EzeeSearchBarComponent } from './ezee-search-bar.component';
import { EzeeEquipmentScannerComponent } from './ezee-equipment-scanner.component';

interface EquipmentSubgroup {
  name: string;
  units: EzeeTruckEquipmentUnit[];
}

@Component({
  standalone: true,
  selector: 'app-ezee-truck-equipment',
  imports: [NativeScriptCommonModule, EzeeSearchBarComponent],
  schemas: [NO_ERRORS_SCHEMA],
  template: `
    <ModalStack dismissEnabled="true" [class]="isDarkTheme ? 'photos-modal' : 'photos-modal photos-light'">
    <GridLayout #inventoryContent rows="auto,*" [class]="isDarkTheme ? 'photos-page' : 'photos-page photos-light'">
      <GridLayout row="0" columns="*,auto" class="photos-header">
        <Label text="Truck Equipment" class="photos-title" marginRight="12" verticalAlignment="center"></Label>
        <Button col="1" text="&#xf00d;" class="fas close-button" accessibilityLabel="Close Truck Equipment"
          verticalAlignment="center" (tap)="close()"></Button>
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
            <GridLayout *ngIf="equipment.length" columns="*,auto" class="inventory-search">
              <app-ezee-search-bar hint="Search equipment" [query]="searchQuery" [dismissOnTapIn]="inventoryContent"
                (queryChange)="filterEquipment($event)"></app-ezee-search-bar>
              <Button col="1" text="&#xf02a;" class="fas close-button" accessibilityLabel="Scan equipment barcode"
                verticalAlignment="center" (tap)="scanEquipment()"></Button>
            </GridLayout>
            <Label *ngIf="searchQuery && !visibleEquipment.length" text="No matching equipment."
              class="inventory-empty" textWrap="true"></Label>
            <Label *ngIf="visibleEquipment.length" [text]="searchQuery ? 'Search Results' : 'Equipment'"
              class="inventory-section"></Label>
            <StackLayout *ngFor="let item of visibleEquipment">
            <GridLayout columns="auto,*,auto,auto" class="inventory-card" (tap)="toggleGroup(item.id)">
              <Label text="&#xf466;" class="fas inventory-badge" verticalAlignment="middle"></Label>
              <Label col="1" [text]="equipmentLabel(item.name)"
                class="inventory-name" textWrap="true" verticalAlignment="middle"></Label>
              <Label col="2" [text]="item.quantity" class="inventory-badge" verticalAlignment="middle"></Label>
              <Label *ngIf="!searchQuery" col="3" class="fas inventory-name" verticalAlignment="middle"
                [text]="expandedGroups.has(item.id) ? '&#xf077;' : '&#xf078;'"></Label>
            </GridLayout>
              <StackLayout *ngIf="searchQuery || expandedGroups.has(item.id)" class="inventory-branch">
                <StackLayout *ngFor="let subgroup of item.subgroups">
                  <GridLayout columns="*,auto,auto" class="inventory-subgroup" accessibilityRole="button"
                    (tap)="toggleSubgroup(subgroup)">
                    <Label [text]="subgroup.name" fontWeight="bold" textWrap="true" verticalAlignment="middle"></Label>
                    <Label col="1" [text]="subgroup.units.length" class="inventory-badge" verticalAlignment="middle"></Label>
                    <Label *ngIf="!searchQuery" col="2" class="fas inventory-name" verticalAlignment="middle"
                      [text]="expandedSubgroups.has(subgroup) ? '&#xf077;' : '&#xf078;'"></Label>
                  </GridLayout>
                  <StackLayout *ngIf="searchQuery || expandedSubgroups.has(subgroup)">
                    <StackLayout *ngFor="let unit of subgroup.units" class="inventory-unit"
                      accessibilityRole="button" (tap)="showDetail(item, unit)">
                      <Label [text]="unit.id === loadingUnitId ? 'Loading…' : unit.id"
                        fontWeight="bold" textWrap="true"></Label>
                      <Label *ngIf="unit.serial" [text]="unit.serial" textWrap="true" fontSize="13"></Label>
                    </StackLayout>
                  </StackLayout>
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
    .inventory-search { margin-bottom: 12; }
    .inventory-empty { text-align: center; padding: 20 8; }
    .inventory-card {
      background-color: rgba(100, 116, 139, 0.12);
      border-radius: 12;
      min-height: 58;
      margin-bottom: 8;
      padding: 10;
    }
    .inventory-name { font-size: 15; margin: 0 10; }
    .inventory-branch { margin: 0 12; }
    .inventory-subgroup {
      padding: 8 10;
      margin-bottom: 6;
      min-height: 44;
      border-radius: 8;
      background-color: rgba(100, 116, 139, 0.12);
    }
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
  public equipment: Array<EzeeTruckEquipmentGroup & { subgroups: EquipmentSubgroup[] }> = [];
  public visibleEquipment: typeof this.equipment = [];
  public searchQuery = '';
  public readonly expandedGroups = new Set<string>();
  public readonly expandedSubgroups = new Set<EquipmentSubgroup>();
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
    private readonly modalService: ModalDialogService,
    private readonly vcRef: ViewContainerRef,
  ) {}

  public ngOnInit(): void {
    this.load();
  }

  public async scanEquipment(): Promise<void> {
    Utils.dismissKeyboard();
    try {
      const result = await this.modalService.showModal(EzeeEquipmentScannerComponent, {
        context: { fieldLabel: 'equipment serial number' },
        viewContainerRef: this.vcRef,
        fullscreen: true,
        stretched: true,
        animated: true,
        ios: { presentationStyle: UIModalPresentationStyle.FullScreen },
      });
      if (typeof result === 'string' && result.trim() && !this.subscriptions.closed) {
        this.filterEquipment(result.trim());
        this.cdr.detectChanges();
      }
    } catch {
      if (!this.subscriptions.closed) {
        await alert('Unable to open the equipment scanner.');
      }
    }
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
        this.equipment = data.equipment.map((group) => ({
          ...group,
          subgroups: this.getSubgroups(group),
        }));
        this.filterEquipment(this.searchQuery);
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
    if (this.searchQuery) {
      return;
    }
    if (!this.expandedGroups.delete(id)) {
      this.expandedGroups.add(id);
    }
  }

  public toggleSubgroup(subgroup: EquipmentSubgroup): void {
    if (this.searchQuery) {
      return;
    }
    if (!this.expandedSubgroups.delete(subgroup)) {
      this.expandedSubgroups.add(subgroup);
    }
  }

  public filterEquipment(value: string): void {
    const query = value.trim().toLowerCase();
    this.searchQuery = query;
    if (!query) {
      this.visibleEquipment = this.equipment;
      return;
    }

    this.visibleEquipment = this.equipment.flatMap((group) => {
      const groupMatches = this.equipmentLabel(group.name).toLowerCase().includes(query);
      const subgroups = group.subgroups.flatMap((subgroup) => {
        if (groupMatches || subgroup.name.toLowerCase().includes(query)) {
          return [subgroup];
        }
        const units = subgroup.units.filter((unit) =>
          [unit.id, unit.serial, unit.brand].some((field) => field?.toLowerCase().includes(query))
        );
        return units.length ? [{ ...subgroup, units }] : [];
      });
      const quantity = subgroups.reduce((total, subgroup) => total + subgroup.units.length, 0);
      return subgroups.length ? [{ ...group, subgroups, quantity }] : [];
    });
  }


  private getSubgroups(group: EzeeTruckEquipmentGroup): EquipmentSubgroup[] {
    const groups = new Map<string, EquipmentSubgroup>();
    for (const unit of group.units ?? []) {
      const prefix = unit.id.slice(0, 3).toUpperCase();
      let name = unit.brand || (group.id === '879' ? 'Other ONUs' : group.name);
      if (group.id === '650') {
        name = prefix === 'GGB' ? 'eero Max 7 (GGB)'
          : prefix === 'GGC' ? 'eero Pro 7 (GGC)'
          : 'Other Routers';
      } else if (group.id === '879') {
        if (unit.brand === 'Nokia') name = 'Nokia (NKB)';
        if (unit.brand === 'Calix') name = 'Calix (SMX)';
      }
      const subgroup = groups.get(name) ?? { name, units: [] };
      subgroup.units.push(unit);
      groups.set(name, subgroup);
    }
    return [...groups.values()];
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
