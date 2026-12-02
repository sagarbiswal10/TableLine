import type { Timestamp } from 'firebase/firestore';
import {
  MemberStatus,
  OrderStatus,
  OrderType,
  PaymentStatus,
  UserRole,
} from '../constants/roles';

export type Permission =
  | 'view_dashboard'
  | 'view_menu'
  | 'edit_menu'
  | 'manage_menu'
  | 'manage_tables'
  | 'view_orders'
  | 'manage_orders'
  | 'access_kitchen'
  | 'manage_staff'
  | 'manage_settings'
  | 'manage_branding'
  | 'pause_ordering'
  | 'manage_business_hours'
  | 'manage_restaurant'
  | 'manage_owner'
  | 'delete_restaurant'
  | 'view_analytics'
  | 'view_sales'
  | 'view_menu_performance'
  | 'view_customer_analytics'
  | 'view_kitchen_analytics'
  | 'export_reports';

export type DayOfWeek =
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday'
  | 'saturday'
  | 'sunday';

export interface TimeWindow {
  /** 24-hour format HH:mm (e.g. "09:00", "18:30") */
  open: string;
  /** 24-hour format HH:mm (e.g. "23:00", "01:00" for overnight) */
  close: string;
}

export interface DayBusinessHours {
  enabled: boolean;
  windows: TimeWindow[];
}

export type WeeklyBusinessHours = Record<DayOfWeek, DayBusinessHours>;

export type ManualStatusOverride = 'AUTOMATIC' | 'FORCE_OPEN' | 'FORCE_CLOSED';
export type RestaurantOperatingState = 'OPEN' | 'CLOSED';
export type OrderingStatus = 'OPEN' | 'PAUSED' | 'CLOSED';

export interface OrderingSettings {
  enableDineInOrdering: boolean;
  enableCounterOrdering: boolean;
  allowOrderingWhenClosed: boolean;
  requireTableForDineIn: boolean;
  requireCustomerName: boolean;
  requireCustomerPhone: boolean;
  allowSpecialInstructions: boolean;
  allowKitchenPauseOrdering: boolean;
  orderingPaused: boolean;
  orderingPauseReason: string;
  orderingPausedAt?: string | null;
  orderingPausedBy?: string | null;
}

export interface NotificationSettings {
  newOrderSound: boolean;
  browserNotifications: boolean;
  orderStatusNotifications: boolean;
}

export interface OperatingStatusResult {
  restaurantStatus: RestaurantOperatingState;
  orderingStatus: OrderingStatus;
  canOrder: boolean;
  reason: string | null;
  isManualOverride: boolean;
  manualStatusOverride: ManualStatusOverride;
  pauseReason: string | null;
  activeWindowLabel: string | null;
  nextChangeLabel: string | null;
}

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface UserMembership {
  restaurantId: string;
  restaurantName: string;
  restaurantSlug: string;
  role: UserRole;
  status: MemberStatus;
  customPermissions?: Permission[];
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type ThemePresetId =
  | 'classic'
  | 'modern'
  | 'luxury'
  | 'minimal'
  | 'cafe'
  | 'dark'
  | 'custom';

export type ThemeFontFamily =
  | 'Inter'
  | 'Poppins'
  | 'Montserrat'
  | 'Playfair Display'
  | 'Roboto';

export type MenuLayoutOption = 'CLASSIC' | 'COMPACT' | 'CARD' | 'LARGE_IMAGE';
export type ItemCardStyle = 'minimal' | 'rounded' | 'elevated';
export type ButtonStyle = 'rounded' | 'pill' | 'square';

export interface SocialLinks {
  instagram: string;
  facebook: string;
  website: string;
  whatsapp: string;
}

export interface RestaurantTheme {
  preset: ThemePresetId;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  backgroundColor: string;
  textColor: string;
  fontFamily: ThemeFontFamily;
  cardStyle: ItemCardStyle;
  buttonStyle: ButtonStyle;
  menuLayout: MenuLayoutOption;
}

export interface BrandingAndThemeDraft {
  logoUrl: string;
  coverImageUrl: string;
  tagline: string;
  socialLinks: SocialLinks;
  theme: RestaurantTheme;
}

export interface SelectedVariantChoice {
  groupId: string;
  groupName: string;
  optionName: string;
  price: number;
}

export interface SelectedAddOnChoice {
  id: string;
  name: string;
  price: number;
}

export interface OrderVariantSnapshot {
  id: string;
  name: string;
  price: number;
}

export interface OrderAddOnSnapshot {
  id: string;
  name: string;
  price: number;
}

export interface CartItem {
  cartItemId: string;
  menuItemId: string;
  categoryId: string;
  name: string;
  imageUrl: string;
  basePrice: number;
  selectedVariant: OrderVariantSnapshot | null;
  selectedVariants: SelectedVariantChoice[];
  selectedAddOns: SelectedAddOnChoice[];
  quantity: number;
  specialInstructions: string;
  unitPrice: number;
  itemTotal: number;
  lineTotal: number;
}

export interface RestaurantCart {
  restaurantId: string;
  restaurantSlug: string;
  restaurantName: string;
  tableId: string | null;
  tableNumber: number | null;
  tableName: string | null;
  qrToken: string | null;
  currency: string;
  items: CartItem[];
  subtotal: number;
  itemCount: number;
  updatedAt: number;
}

export interface Restaurant {
  restaurantId: string;
  ownerId: string;
  name: string;
  slug: string;
  description: string;
  tagline?: string;
  logoUrl: string;
  coverImageUrl: string;
  socialLinks?: SocialLinks;
  theme?: RestaurantTheme;
  phone: string;
  email: string;
  website?: string;
  whatsapp?: string;
  address: string;
  addressLine2?: string;
  city: string;
  state: string;
  pincode?: string;
  country: string;
  currency: string;
  timezone: string;
  isPublished: boolean;
  isOpen: boolean;
  businessHours?: WeeklyBusinessHours;
  manualStatusOverride?: ManualStatusOverride;
  manualOverrideReason?: string;
  orderingSettings?: OrderingSettings;
  notificationSettings?: NotificationSettings;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface PublicRestaurant {
  restaurantId: string;
  ownerId: string;
  name: string;
  slug: string;
  description: string;
  tagline?: string;
  logoUrl: string;
  coverImageUrl: string;
  socialLinks?: SocialLinks;
  theme?: RestaurantTheme;
  city: string;
  state: string;
  pincode?: string;
  country: string;
  currency: string;
  timezone: string;
  isPublished: boolean;
  isOpen: boolean;
  businessHours?: WeeklyBusinessHours;
  manualStatusOverride?: ManualStatusOverride;
  manualOverrideReason?: string;
  orderingSettings?: OrderingSettings;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface StaffMember {
  uid: string;
  restaurantId: string;
  name: string;
  email: string;
  phone?: string;
  role: UserRole;
  status: MemberStatus;
  customPermissions?: Permission[];
  invitedBy?: string | null;
  invitedAt?: Timestamp | null;
  lastLoginAt?: Timestamp | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface StaffInvite {
  id: string;
  emailHash: string;
  restaurantId: string;
  restaurantName: string;
  restaurantSlug: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  status: MemberStatus;
  customPermissions: Permission[];
  invitedBy: string;
  invitedByName: string;
  claimedByUid?: string | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type AuditLogAction =
  | 'STAFF_CREATED'
  | 'STAFF_ROLE_CHANGED'
  | 'STAFF_PERMISSIONS_CHANGED'
  | 'STAFF_DEACTIVATED'
  | 'STAFF_REACTIVATED'
  | 'BUSINESS_HOURS_UPDATED'
  | 'ORDERING_PAUSED'
  | 'ORDERING_RESUMED'
  | 'RESTAURANT_FORCE_CLOSED'
  | 'RESTAURANT_FORCE_OPEN'
  | 'RESTAURANT_AUTO_SCHEDULE'
  | 'GENERAL_SETTINGS_UPDATED'
  | 'ORDERING_SETTINGS_UPDATED'
  | 'MENU_ITEM_CREATED'
  | 'MENU_ITEM_UPDATED'
  | 'MENU_ITEM_PRICE_CHANGED'
  | 'MENU_ITEM_DELETED'
  | 'ORDER_CANCELLED'
  | 'ORDER_PREP_TIME_UPDATED';

export interface AuditLogEntry {
  id: string;
  restaurantId: string;
  action: AuditLogAction;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  targetId?: string | null;
  targetName?: string | null;
  summary: string;
  details?: string;
  createdAt: Timestamp | null;
}

export interface MenuCategory {
  id: string;
  restaurantId: string;
  name: string;
  description: string;
  imageUrl: string;
  sortOrder: number;
  isActive: boolean;
  isPublished: boolean;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface MenuCategoryInput {
  name: string;
  description: string;
  imageUrl: string;
  isActive: boolean;
  isPublished: boolean;
  sortOrder?: number;
}

export interface MenuItemVariantOption {
  name: string;
  price: number;
}

export interface MenuItemVariantGroup {
  id: string;
  name: string;
  required: boolean;
  options: MenuItemVariantOption[];
}

export interface MenuItemAddOn {
  id: string;
  name: string;
  price: number;
  required: boolean;
}

export interface MenuItem {
  id: string;
  restaurantId: string;
  categoryId: string;
  name: string;
  description: string;
  price: number;
  imageUrl: string;
  isVegetarian: boolean;
  isVegan: boolean;
  isSpicy: boolean;
  isAvailable: boolean;
  isPublished: boolean;
  featured: boolean;
  sortOrder: number;
  variants: MenuItemVariantGroup[];
  addOns: MenuItemAddOn[];
  tags: string[];
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface MenuItemInput {
  categoryId: string;
  name: string;
  description: string;
  price: number;
  imageUrl: string;
  isVegetarian: boolean;
  isVegan: boolean;
  isSpicy: boolean;
  isAvailable: boolean;
  isPublished: boolean;
  featured: boolean;
  sortOrder?: number;
  variants: MenuItemVariantGroup[];
  addOns: MenuItemAddOn[];
  tags: string[];
}

export enum MenuScanStatus {
  UPLOADED = 'UPLOADED',
  PROCESSING = 'PROCESSING',
  REVIEW = 'REVIEW',
  IMPORTED = 'IMPORTED',
  FAILED = 'FAILED',
}

export interface MenuScan {
  id: string;
  restaurantId: string;
  fileName: string;
  fileType: string;
  fileUrl: string;
  status: MenuScanStatus;
  createdBy: string;
  createdByName: string;
  extractedCategoriesCount: number;
  extractedItemsCount: number;
  errorMessage: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ExtractedReviewItem {
  tempId: string;
  included: boolean;
  name: string;
  description: string;
  price: number | null;
  currency: string;
  variants: MenuItemVariantGroup[];
  addOns: MenuItemAddOn[];
  isVegetarian: boolean | null;
  isVegan: boolean;
  isSpicy: boolean;
  isAvailable: boolean;
  tags: string[];
  needsReview: boolean;
  reviewReason: string;
  isPossibleDuplicate: boolean;
  duplicateSource?: 'scan' | 'existing' | null;
}

export interface ExtractedReviewCategory {
  tempId: string;
  name: string;
  description: string;
  items: ExtractedReviewItem[];
}

export interface ExtractedMenuReview {
  restaurantName: string;
  restaurantDescription: string;
  qualityWarning: string;
  categories: ExtractedReviewCategory[];
}

export type MenuFilterType =
  | 'all'
  | 'available'
  | 'unavailable'
  | 'published'
  | 'draft'
  | 'vegetarian'
  | 'vegan'
  | 'spicy';

export interface RestaurantTable {
  id: string;
  restaurantId: string;
  tableNumber: number;
  tableName: string;
  qrToken: string;
  isActive: boolean;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface PublicTableToken {
  qrToken: string;
  restaurantId: string;
  tableId: string;
  tableNumber: number;
  tableName: string;
  isActive: boolean;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface RestaurantTableInput {
  tableNumber: number;
  tableName: string;
  isActive: boolean;
}

export type TableFilterStatus = 'all' | 'active' | 'inactive';

export type CustomerTableContextStatus =
  | 'idle'
  | 'loading'
  | 'none'
  | 'valid'
  | 'inactive'
  | 'invalid'
  | 'error';

export interface CustomerTableContextState {
  status: CustomerTableContextStatus;
  restaurantId: string | null;
  tableId: string | null;
  tableNumber: number | null;
  tableName: string | null;
  qrToken: string | null;
  isValid: boolean;
  isActive: boolean;
  notice: string | null;
}

export interface OrderCustomerInfo {
  name: string;
  phone: string;
}

export interface OrderItemSnapshot {
  menuItemId: string;
  categoryId: string;
  categoryName?: string;
  name: string;
  imageUrl: string;
  quantity: number;
  basePrice: number;
  variant: OrderVariantSnapshot | null;
  variants: SelectedVariantChoice[];
  addOns: OrderAddOnSnapshot[];
  unitPrice: number;
  itemTotal: number;
  specialInstructions: string;
}

export interface OrderStatusHistoryEntry {
  status: OrderStatus;
  timestamp: Timestamp | string;
  changedBy?: string;
  changedByRole?: UserRole | 'CUSTOMER' | 'SYSTEM';
  preparationTimeMinutes?: number;
  note?: string;
}

export interface PreparationTimeAuditEntry {
  action: 'PREPARATION_TIME_CHANGED';
  previousEstimatedReadyAt: string | null;
  newEstimatedReadyAt: string;
  previousDurationMinutes: number | null;
  newDurationMinutes: number;
  adjustmentType: 'EXTEND' | 'SET';
  changedBy: string;
  changedByRole: UserRole;
  timestamp: string;
}

export interface PublicOrderTimelineEntry {
  status: OrderStatus;
  timestamp: string;
}

export interface Order {
  id: string;
  restaurantId: string;
  tableId: string | null;
  tableNumber: number | null;
  orderNumber: string;
  accessToken: string;
  requestId: string;
  customer: OrderCustomerInfo;
  items: OrderItemSnapshot[];
  subtotal: number;
  tax: number;
  serviceCharge: number;
  total: number;
  currency: string;
  orderType: OrderType;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  notes: string;
  statusHistory: OrderStatusHistoryEntry[];
  preparationTimeMinutes: number | null;
  preparationStartedAt: Timestamp | null;
  estimatedReadyAt: Timestamp | null;
  readyAt?: Timestamp | null;
  completedAt?: Timestamp | null;
  preparationTimeHistory?: PreparationTimeAuditEntry[];
  cancelReason?: string | null;
  cancelNote?: string | null;
  cancelledAt?: Timestamp | null;
  cancelledBy?: string | null;
  cancelledByRole?: UserRole | 'CUSTOMER' | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface PublicOrderView {
  orderId: string;
  restaurantId: string;
  restaurantSlug: string;
  restaurantName: string;
  accessToken: string;
  orderNumber: string;
  tableId: string | null;
  tableNumber: number | null;
  customerName: string;
  items: OrderItemSnapshot[];
  subtotal: number;
  tax: number;
  serviceCharge: number;
  total: number;
  currency: string;
  orderType: OrderType;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  notes: string;
  preparationTimeMinutes: number | null;
  preparationStartedAt: Timestamp | null;
  estimatedReadyAt: Timestamp | null;
  cancelReason?: string | null;
  cancelledAt?: Timestamp | null;
  statusTimeline?: PublicOrderTimelineEntry[];
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface SessionOrderReference {
  orderId: string;
  orderNumber: string;
  restaurantId: string;
  restaurantSlug: string;
  restaurantName: string;
  accessToken: string;
  tableNumber: number | null;
  total: number;
  currency: string;
  createdAtMs: number;
}

export interface CreateRestaurantInput {
  name: string;
  slug?: string;
  description?: string;
  phone?: string;
  email?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  currency?: string;
  timezone?: string;
}

export interface UpdateRestaurantProfileInput {
  name: string;
  description: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  state: string;
  country: string;
  currency: string;
  timezone: string;
  isPublished: boolean;
  isOpen: boolean;
}

export interface GeneralSettingsInput {
  name: string;
  slug: string;
  description: string;
  phone: string;
  email: string;
  website: string;
  whatsapp: string;
  address: string;
  addressLine2: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
  currency: string;
  timezone: string;
}

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  type: ToastType;
  title: string;
  description?: string;
  duration?: number;
}

// -----------------------------------------------------------------------------
// Analytics & Reporting Types (Prompt 8)
// -----------------------------------------------------------------------------
export type AnalyticsDatePreset =
  | 'today'
  | 'yesterday'
  | 'last_7_days'
  | 'last_30_days'
  | 'this_month'
  | 'last_month'
  | 'custom';

export interface AnalyticsDateRangeSelection {
  preset: AnalyticsDatePreset;
  /** YYYY-MM-DD in restaurant timezone (used when preset === 'custom') */
  customStartDate?: string;
  /** YYYY-MM-DD in restaurant timezone (used when preset === 'custom') */
  customEndDate?: string;
}

export interface DailyAnalyticsSummaryDoc {
  restaurantId: string;
  /** YYYY-MM-DD in restaurant timezone */
  date: string;
  timezone: string;
  currency: string;
  orderCount: number;
  completedOrders: number;
  cancelledOrders: number;
  grossOrderValue: number;
  completedRevenue: number;
  cancelledValue: number;
  subtotalTotal: number;
  taxTotal: number;
  serviceChargeTotal: number;
  hourlyOrders: Record<string, number>;
  hourlyRevenue: Record<string, number>;
  updatedAt: Timestamp | null;
}
