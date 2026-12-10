export interface EzeeContactMethod {
  type: string;
  value: string;
  billing: boolean;
}

export interface EzeeCustomer {
  subscriberNumber: string | null;
  status: string | null;
  fullName: string;
  firstName: string;
  lastName: string | null;
  phones: EzeeContactMethod[];
  emails: EzeeContactMethod[];
  contactMethods: EzeeContactMethod[];
}

export interface EzeePricingItem {
  code: string;
  description: string;
  category: string;
  quantity: number;
  unitPrice: number;
  total: number;
  source: string;
  workType?: string;
}

export interface EzeeOrderPricing {
  base: EzeePricingItem | null;
  extras: EzeePricingItem[];
  total: number;
  estimated: boolean;
  priceConfigured: boolean;
}

export interface EzeeOrderNoteAuthor {
  name: string;
  techCode: string;
}

export interface EzeeOrderNote {
  text: string;
  author: EzeeOrderNoteAuthor | null;
  createdAt: string | null;
  editedBy: EzeeOrderNoteAuthor | null;
  editedAt: string | null;
}

export interface EzeeOrderChargeUpdate {
  code: string;
  quantity: number;
}

export interface EzeeOrderEquipment {
  id: string;
  serial: string;
  model: string;
  action: string;
}

export interface EzeeOrderEquipmentResponse {
  statusCode: number;
  message: string;
  error: boolean;
  data: {
    number: string;
    equipment: EzeeOrderEquipment[];
  };
}

export interface EzeeOrderPackage {
  code: string | null;
  name: string;
  action: string | null;
  startDate: string | null;
  endDate: string | null;
}

export interface EzeeSuggestedEquipment {
  model: string;
  quantity: number;
}

export interface EzeeOrderPackagesResponse {
  statusCode: number;
  message: string;
  error: boolean;
  data: {
    number: string;
    currentPackages: EzeeOrderPackage[];
    scheduledPackages: EzeeOrderPackage[];
    otherPackages: EzeeOrderPackage[];
    suggestedEquipment: EzeeSuggestedEquipment[];
  };
}

export interface EzeeWorkOrderInfo {
  residenceType: string | null;
  homeStatus: string | null;
  activationDate: string | null;
  aerial: boolean | null;
  wired: boolean | null;
  dropConnected: boolean | null;
  signal: string | null;
  lightLevels: string | null;
  headEnd: string | null;
  propertyType: string | null;
  designArea: string | null;
  hub: string | null;
  mapCode: string | null;
  node: string | null;
  segment: string | null;
  techRegion: string | null;
  terminal: string | null;
  terminalType: string | null;
}

export interface EzeeWorkOrderInfoResponse {
  statusCode: number;
  message: string;
  error: boolean;
  data: EzeeWorkOrderInfo & {
    number: string;
  };
}

export interface EzeeOspTicketFields {
  customerType: string;
  node: string;
  workOrderNumber: string;
  address: string;
  terminalLocation: string;
  issue: string;
  serviceDate: string;
  dateOfTest: string;
  tech: string;
  supervisor: string;
  techNotes: string;
}

export interface EzeeOspTicketTemplateResponse {
  statusCode: number;
  message: string;
  error: boolean;
  data: {
    fields: EzeeOspTicketFields;
    template: string;
  };
}

export interface EzeeAddOrderEquipmentResponse {
  statusCode: number;
  message: string;
  error: boolean;
  data: {
    number: string;
    id: string;
    serial: string;
  };
}

export interface EzeeSwapOrderEquipmentResponse {
  statusCode: number;
  message: string;
  error: boolean;
  data: {
    number: string;
    removeId: string;
    removeSerial: string | null;
    id: string;
    serial: string | null;
  };
}

export interface EzeeChargeOption {
  code: string;
  description: string;
  category: string;
  unitType: string;
  unitPrice: number;
}

export interface EzeeChargeOptionsResponse {
  statusCode: number;
  error?: boolean;
  data: {
    number: string;
    date: string;
    options: EzeeChargeOption[];
    notes?: string | null;
  };
}

export interface EzeeAddOrderNoteResponse {
  statusCode: number;
  message: string;
  error: boolean;
  data: {
    number: string;
  };
}

export interface EzeeOrderCustomerResponse {
  statusCode: number;
  message: string;
  error: boolean;
  data: {
    number: string;
    customer: EzeeCustomer | null;
  };
}

export interface EzeeOrderNotesResponse {
  statusCode: number;
  message: string;
  error: boolean;
  data: {
    number: string;
    notes: EzeeOrderNote[];
  };
}

export interface EzeeFinalizeReason {
  reason: string;
  reasonId: number;
  description: string;
}

export interface EzeeFinalizeOptions {
  reasons: EzeeFinalizeReason[];
  finalSecondaryReasonsRequired: boolean;
  secondaryReasonsRequired: boolean;
}

export interface EzeeFinalizeOrderResponse {
  statusCode: number;
  message: string;
  error: boolean;
  data: {
    number: string;
    reason: string;
    reasonId: number;
  };
}

export interface EzeeOrderStatusResponse {
  statusCode: number;
  message: string;
  error: boolean;
  data: {
    number: string;
    status: string;
  };
}

export interface EzeePreProvisionOrderResponse {
  statusCode: number;
  message: string;
  error: boolean;
  data: {
    number: string;
  };
}

export interface EzeeOrder {
  number: string;
  status?: string;
  date: string;
  timeFrom: string | null;
  timeTo: string | null;
  workType: string;
  workTypeDescription?: string;
  initialReason: string | null;
  workUnits: unknown;
  callFirst: unknown;
  address: string;
  detailPath: string;
  notes?: EzeeOrderNote[];
  finalizeOptions?: EzeeFinalizeOptions | null;
  pricing?: EzeeOrderPricing | null;
  customer: EzeeCustomer;
}

export interface EzeeOrderGroup {
  count: number;
  orders: EzeeOrder[];
}

export interface EzeeOrdersDay {
  date: string;
  pending: EzeeOrderGroup;
  completed: EzeeOrderGroup;
}

export interface EzeeOrderListItem extends EzeeOrder {
  workflowStatus: 'Pending' | 'Completed';
}

export interface EzeeOrdersResponse {
  statusCode: number;
  message: string;
  error: boolean;
  data: EzeeOrdersDay;
}

export interface EzeeOrdersByDateResponse {
  statusCode: number;
  message: string;
  error: boolean;
  data: {
    startDate: string;
    endDate: string;
    count: number;
    orders: Array<Partial<EzeeOrder> & {
      number: string;
      date: string;
      state?: string;
    }>;
  };
}
export interface EzeeTruckEquipmentUnit {
  id: string;
  serial: string | null;
  brand?: string | null;
}

export interface EzeeTruckEquipmentGroup {
  id: string;
  name: string;
  quantity: number;
  units: EzeeTruckEquipmentUnit[];
}

export interface EzeeTruckEquipmentDetail extends EzeeTruckEquipmentUnit {
  mac: string | null;
  model: string | null;
  manufacturer: string | null;
  headEnd: string | null;
}
